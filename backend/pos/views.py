import os
from datetime import timedelta
from decimal import Decimal

import cloudinary.uploader
from django.conf import settings
from django.db import transaction
from django.db.models import Count, Sum
from django.db.models.deletion import ProtectedError
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from decimal import Decimal, InvalidOperation

from .models import (
    BakeryBatch,
    MenuItem,
    Order,
    OrderItem,
    ShopExpense,
    StaffShift,
    User,
    VoidRequest,
)
from .permissions import IsAdminRole, IsStaffOrAdmin
from .serializers import (
    BakeryBatchSerializer,
    MenuItemSerializer,
    OrderSerializer,
    ShopExpenseSerializer,
    StaffAccountSerializer,
    StaffShiftSerializer,
    VoidRequestSerializer,
)


def _upload_menu_image(request):
    uploaded_file = request.FILES.get("image")
    cloud_name = os.environ.get("CLOUDINARY_CLOUD_NAME") or getattr(
        settings, "CLOUDINARY_CLOUD_NAME", None
    )
    if not uploaded_file or not cloud_name:
        return None
    upload_result = cloudinary.uploader.upload(
        uploaded_file,
        folder="the-mist-point/menu",
        overwrite=True,
        invalidate=True,
    )
    return upload_result.get("secure_url")


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def current_user_profile(request):
    return Response({
        "id": request.user.id,
        "username": request.user.username,
        "full_name": request.user.full_name,
        "role": request.user.role,
    })


class StaffAccountViewSet(viewsets.ModelViewSet):
    queryset = User.objects.filter(role__in=("ADMIN", "USER")).order_by("role", "username")
    serializer_class = StaffAccountSerializer
    permission_classes = [IsAdminRole]

    def partial_update(self, request, *args, **kwargs):
        target_user = self.get_object()
        if (
            target_user.id == request.user.id
            and "is_active" in request.data
            and request.data["is_active"] is False
        ):
            return Response(
                {"error": "You cannot disable your currently signed-in Admin account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().partial_update(request, *args, **kwargs)


class MenuItemViewSet(viewsets.ModelViewSet):
    queryset = MenuItem.objects.filter(is_active=True).order_by("category", "name")
    serializer_class = MenuItemSerializer
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsStaffOrAdmin()]
        return [IsAdminRole()]

    def _build_payload(self, request):
        payload = {}
        for key, value in request.data.items():
            if key == "image" and hasattr(value, "read"):
                continue
            payload[key] = value
        return payload

    def _save_item(self, request, instance=None, partial=False):
        payload = self._build_payload(request)
        secure_url = _upload_menu_image(request)

        serializer = self.get_serializer(
            instance,
            data=payload,
            partial=partial,
        )
        serializer.is_valid(raise_exception=True)

        if secure_url:
            serializer.save(image_url=secure_url)
        else:
            serializer.save()

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED if instance is None else status.HTTP_200_OK,
        )

    def create(self, request, *args, **kwargs):
        return self._save_item(request, instance=None, partial=False)

    def update(self, request, *args, **kwargs):
        return self._save_item(request, instance=self.get_object(), partial=False)

    def partial_update(self, request, *args, **kwargs):
        return self._save_item(request, instance=self.get_object(), partial=True)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        try:
            instance.delete()
        except ProtectedError:
            instance.is_active = False
            instance.save()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["post"], permission_classes=[IsAdminRole])
    def rename_category(self, request):
        old_cat = str(request.data.get("old_category", "")).strip().upper()
        new_cat = str(request.data.get("new_category", "")).strip().upper()
        if not old_cat or not new_cat:
            return Response(
                {"error": "Both old_category and new_category are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        updated_count = MenuItem.objects.filter(category__iexact=old_cat).update(category=new_cat)
        return Response({
            "old_category": old_cat,
            "new_category": new_cat,
            "updated_count": updated_count,
        })

    @action(detail=False, methods=["post"], permission_classes=[IsAdminRole])
    def delete_category(self, request):
        cat = str(request.data.get("category", "")).strip().upper()
        reassign_to = str(request.data.get("reassign_to", "")).strip().upper()

        if not cat:
            return Response(
                {"error": "category is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        items = MenuItem.objects.filter(category__iexact=cat, is_active=True)

        if reassign_to and reassign_to != cat:
            moved_count = items.update(category=reassign_to)
            return Response({
                "category": cat,
                "action": "reassigned",
                "reassign_to": reassign_to,
                "affected_count": moved_count,
            })

        deleted_count = 0
        archived_count = 0
        for item in items:
            try:
                item.delete()
                deleted_count += 1
            except ProtectedError:
                item.is_active = False
                item.save()
                archived_count += 1

        return Response({
            "category": cat,
            "action": "deleted",
            "deleted_count": deleted_count,
            "archived_count": archived_count,
        })


class BakeryBatchViewSet(viewsets.ModelViewSet):
    queryset = BakeryBatch.objects.all().order_by("-created_at")
    serializer_class = BakeryBatchSerializer
    permission_classes = [IsAdminRole]

    @transaction.atomic
    def perform_create(self, serializer):
        batch = serializer.save(
            created_by=self.request.user,
            remaining_qty=serializer.validated_data["baked_qty"],
        )
        item = batch.menu_item
        item.track_batch_stock = True
        item.current_stock += batch.baked_qty
        item.save()


def _parse_decimal(value, default=Decimal("0.00")):
    if value is None or value == "":
        return default
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return default


class StaffShiftViewSet(viewsets.ModelViewSet):
    queryset = StaffShift.objects.all().order_by("-opened_at")
    serializer_class = StaffShiftSerializer
    permission_classes = [IsStaffOrAdmin]

    def get_permissions(self):
        if self.action == "destroy":
            return [IsAdminRole()]
        return [IsStaffOrAdmin()]

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        try:
            instance.delete()
        except ProtectedError:
            return Response(
                {
                    "error": "Cannot delete this shift because orders are linked to it. Reopen or keep it for audit records."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["post"])
    @transaction.atomic
    def open_shift(self, request):
        existing = (
            StaffShift.objects.select_for_update()
            .filter(staff=request.user, is_open=True)
            .order_by("-opened_at")
            .first()
        )
        if existing:
            return Response(StaffShiftSerializer(existing).data)

        opening_cash = _parse_decimal(request.data.get("opening_cash"), Decimal("0.00"))
        shift = StaffShift.objects.create(
            staff=request.user,
            opening_cash=opening_cash,
        )
        return Response(StaffShiftSerializer(shift).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def blind_close(self, request, pk=None):
        shift = self.get_object()
        declared = _parse_decimal(request.data.get("declared_closing_cash"), Decimal("0.00"))
        shift.declared_closing_cash = declared
        if not shift.closed_at:
            shift.closed_at = timezone.now()
        shift.is_open = False
        shift.save()
        if request.user.role == "ADMIN":
            return Response(StaffShiftSerializer(shift).data)
        return Response({
            "status": "Blind shift close saved and submitted for owner audit.",
            "declared_closing_cash": float(shift.declared_closing_cash),
        })

    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    @transaction.atomic
    def reopen(self, request, pk=None):
        shift = self.get_object()
        shift.is_open = True
        shift.closed_at = None
        shift.save()
        return Response(StaffShiftSerializer(shift).data)


class OrderViewSet(viewsets.ModelViewSet):
    queryset = Order.objects.all().order_by("-created_at")
    serializer_class = OrderSerializer

    def get_permissions(self):
        if self.action in ("update", "partial_update", "destroy"):
            return [IsAdminRole()]
        return [IsStaffOrAdmin()]

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        shift = (
            StaffShift.objects.select_for_update()
            .filter(staff=request.user, is_open=True)
            .order_by("-opened_at")
            .first()
        )
        if not shift:
            return Response({"error": "Open a shift before billing."}, status=status.HTTP_400_BAD_REQUEST)

        items_payload = request.data.get("items", [])
        payment_mode = request.data.get("payment_mode")
        if payment_mode not in ("CASH", "ONLINE") or not isinstance(items_payload, list) or not items_payload:
            return Response(
                {"error": "Valid payment_mode (CASH/ONLINE) and items required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_tendered = request.data.get("cash_tendered")
        tendered_dec = (
            _parse_decimal(raw_tendered, Decimal("0.00"))
            if raw_tendered not in (None, "")
            else None
        )

        total = Decimal("0.00")
        bill_no = f"PJB-{timezone.now().strftime('%y%m%d%H%M%S%f')[:18]}"
        order = Order.objects.create(
            bill_number=bill_no,
            shift=shift,
            cashier=request.user,
            payment_mode=payment_mode,
            total_amount=Decimal("0.00"),
            cash_tendered=tendered_dec,
            note=str(request.data.get("note", "") or "").strip()[:200],
        )

        for entry in items_payload:
            if not isinstance(entry, dict) or "menu_item_id" not in entry:
                transaction.set_rollback(True)
                return Response({"error": "Each cart item must include menu_item_id."}, status=status.HTTP_400_BAD_REQUEST)

            try:
                qty = int(entry.get("quantity", 0))
            except (ValueError, TypeError):
                qty = 0
            if qty <= 0:
                transaction.set_rollback(True)
                return Response({"error": "Item quantity must be greater than 0."}, status=status.HTTP_400_BAD_REQUEST)

            menu_item = MenuItem.objects.select_for_update().filter(id=entry["menu_item_id"]).first()
            if not menu_item:
                transaction.set_rollback(True)
                return Response({"error": "Selected menu item was not found."}, status=status.HTTP_400_BAD_REQUEST)

            if menu_item.track_batch_stock:
                if menu_item.current_stock < qty:
                    transaction.set_rollback(True)
                    return Response(
                        {"error": f"Only {menu_item.current_stock} left for {menu_item.name}."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                menu_item.current_stock -= qty
                menu_item.save()

            line_total = menu_item.price * qty
            total += line_total
            OrderItem.objects.create(
                order=order,
                menu_item=menu_item,
                quantity=qty,
                unit_price=menu_item.price,
            )

        order.total_amount = total
        order.save()

        if payment_mode == "CASH":
            shift.expected_cash += total
        else:
            shift.expected_online += total
        shift.save()

        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


class OrderViewSet(viewsets.ModelViewSet):
    queryset = Order.objects.all().order_by("-created_at")
    serializer_class = OrderSerializer

    def get_permissions(self):
        if self.action in ("update", "partial_update", "destroy"):
            return [IsAdminRole()]
        return [IsStaffOrAdmin()]

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        shift = StaffShift.objects.filter(staff=request.user, is_open=True).first()
        if not shift:
            return Response({"error": "Open a shift before billing."}, status=400)

        items_payload = request.data.get("items", [])
        payment_mode = request.data.get("payment_mode")
        if payment_mode not in ("CASH", "ONLINE") or not items_payload:
            return Response(
                {"error": "Valid payment_mode (CASH/ONLINE) and items required."},
                status=400,
            )

        total = Decimal("0.00")
        bill_no = f"PJB-{timezone.now().strftime('%y%m%d%H%M%S')}"
        order = Order.objects.create(
            bill_number=bill_no,
            shift=shift,
            cashier=request.user,
            payment_mode=payment_mode,
            total_amount=Decimal("0.00"),
            cash_tendered=request.data.get("cash_tendered"),
            note=request.data.get("note", ""),
        )

        for entry in items_payload:
            menu_item = MenuItem.objects.select_for_update().get(id=entry["menu_item_id"])
            qty = int(entry["quantity"])
            if menu_item.track_batch_stock:
                if menu_item.current_stock < qty:
                    transaction.set_rollback(True)
                    return Response(
                        {"error": f"Only {menu_item.current_stock} left for {menu_item.name}."},
                        status=400,
                    )
                menu_item.current_stock -= qty
                menu_item.save()

            line_total = menu_item.price * qty
            total += line_total
            OrderItem.objects.create(
                order=order,
                menu_item=menu_item,
                quantity=qty,
                unit_price=menu_item.price,
            )

        order.total_amount = total
        order.save()

        if payment_mode == "CASH":
            shift.expected_cash += total
        else:
            shift.expected_online += total
        shift.save()

        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


class VoidRequestViewSet(viewsets.ModelViewSet):
    queryset = VoidRequest.objects.all().order_by("-created_at")
    serializer_class = VoidRequestSerializer

    def get_permissions(self):
        if self.action in ("update", "partial_update", "destroy"):
            return [IsAdminRole()]
        return [IsStaffOrAdmin()]

    def perform_create(self, serializer):
        void_req = serializer.save(requested_by=self.request.user)
        void_req.order.status = "VOID_PENDING"
        void_req.order.save()

    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    @transaction.atomic
    def decide(self, request, pk=None):
        void_req = self.get_object()
        decision = request.data.get("decision")
        void_req.status = decision
        void_req.reviewed_by = request.user
        void_req.reviewed_at = timezone.now()
        void_req.save()

        order = void_req.order
        if decision == "APPROVED":
            order.status = "VOIDED"
            if order.payment_mode == "CASH":
                order.shift.expected_cash -= order.total_amount
            else:
                order.shift.expected_online -= order.total_amount
            order.shift.save()
        else:
            order.status = "COMPLETED"
        order.save()
        return Response(VoidRequestSerializer(void_req).data)


class ShopExpenseViewSet(viewsets.ModelViewSet):
    queryset = ShopExpense.objects.all().order_by("-expense_date", "-id")
    serializer_class = ShopExpenseSerializer
    permission_classes = [IsAdminRole]

    def perform_create(self, serializer):
        serializer.save(recorded_by=self.request.user)

    @action(detail=False, methods=["get"], permission_classes=[IsAdminRole])
    def profit_loss_summary(self, request):
        period = str(request.query_params.get("period", "today")).strip().lower()
        now = timezone.localtime(timezone.now())
        today = now.date()

        completed_orders = Order.objects.filter(status="COMPLETED")
        expenses_qs = ShopExpense.objects.all()

        if period == "today":
            start_dt = now.replace(hour=0, minute=0, second=0, microsecond=0)
            completed_orders = completed_orders.filter(created_at__gte=start_dt)
            expenses_qs = expenses_qs.filter(expense_date=today)
        elif period == "week":
            start_dt = (now - timedelta(days=6)).replace(hour=0, minute=0, second=0, microsecond=0)
            completed_orders = completed_orders.filter(created_at__gte=start_dt)
            expenses_qs = expenses_qs.filter(expense_date__gte=today - timedelta(days=6))
        elif period == "month":
            start_dt = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
            completed_orders = completed_orders.filter(created_at__gte=start_dt)
            expenses_qs = expenses_qs.filter(expense_date__gte=today.replace(day=1))
        else:
            period = "all"

        cash_rev = (
            completed_orders.filter(payment_mode="CASH").aggregate(s=Sum("total_amount"))["s"]
            or Decimal("0.00")
        )
        online_rev = (
            completed_orders.filter(payment_mode="ONLINE").aggregate(s=Sum("total_amount"))["s"]
            or Decimal("0.00")
        )
        gross_rev = cash_rev + online_rev
        total_expenses = expenses_qs.aggregate(s=Sum("amount"))["s"] or Decimal("0.00")
        net_profit = gross_rev - total_expenses

        margin_pct = round(float((net_profit / gross_rev) * 100), 2) if gross_rev > 0 else 0.0
        cash_pct = round(float((cash_rev / gross_rev) * 100), 1) if gross_rev > 0 else 0.0
        online_pct = round(float((online_rev / gross_rev) * 100), 1) if gross_rev > 0 else 0.0

        expense_breakdown = list(
            expenses_qs.values("category")
            .annotate(total=Sum("amount"), count=Count("id"))
            .order_by("-total")
        )

        # Build chart series based on selected period (today = hourly blocks, week = last 7 days, month/all = daily/monthly)
        series = []
        if period == "today":
            all_today_orders = list(
                Order.objects.filter(
                    status="COMPLETED",
                    created_at__gte=now.replace(hour=0, minute=0, second=0, microsecond=0),
                )
            )
            all_today_exp = list(ShopExpense.objects.filter(expense_date=today))
            for start_hr in range(6, 24, 3):
                end_hr = start_hr + 2
                label = f"{start_hr:02d}:00-{end_hr:02d}:59"
                rev = sum(
                    float(o.total_amount)
                    for o in all_today_orders
                    if start_hr <= timezone.localtime(o.created_at).hour <= end_hr
                )
                exp = sum(
                    float(e.amount)
                    for e in all_today_exp
                    if getattr(e, "created_at", None)
                    and start_hr <= timezone.localtime(e.created_at).hour <= end_hr
                )
                series.append({"label": label, "revenue": round(rev, 2), "expense": round(exp, 2)})
        elif period == "week":
            for offset in range(6, -1, -1):
                day = today - timedelta(days=offset)
                day_start = timezone.make_aware(
                    timezone.datetime(day.year, day.month, day.day, 0, 0, 0)
                )
                day_end = day_start + timedelta(days=1)
                rev = (
                    Order.objects.filter(
                        status="COMPLETED", created_at__gte=day_start, created_at__lt=day_end
                    ).aggregate(s=Sum("total_amount"))["s"]
                    or Decimal("0.00")
                )
                exp = (
                    ShopExpense.objects.filter(expense_date=day).aggregate(s=Sum("amount"))["s"]
                    or Decimal("0.00")
                )
                series.append({
                    "label": day.strftime("%a %d"),
                    "revenue": float(rev),
                    "expense": float(exp),
                })
        elif period == "month":
            for day_num in range(1, today.day + 1):
                day = today.replace(day=day_num)
                day_start = timezone.make_aware(
                    timezone.datetime(day.year, day.month, day.day, 0, 0, 0)
                )
                day_end = day_start + timedelta(days=1)
                rev = (
                    Order.objects.filter(
                        status="COMPLETED", created_at__gte=day_start, created_at__lt=day_end
                    ).aggregate(s=Sum("total_amount"))["s"]
                    or Decimal("0.00")
                )
                exp = (
                    ShopExpense.objects.filter(expense_date=day).aggregate(s=Sum("amount"))["s"]
                    or Decimal("0.00")
                )
                series.append({
                    "label": f"{day_num:02d}",
                    "revenue": float(rev),
                    "expense": float(exp),
                })
        else:
            # All time: last 6 months
            for m_offset in range(5, -1, -1):
                year = now.year
                month = now.month - m_offset
                while month <= 0:
                    month += 12
                    year -= 1
                rev = (
                    Order.objects.filter(
                        status="COMPLETED", created_at__year=year, created_at__month=month
                    ).aggregate(s=Sum("total_amount"))["s"]
                    or Decimal("0.00")
                )
                exp = (
                    ShopExpense.objects.filter(
                        expense_date__year=year, expense_date__month=month
                    ).aggregate(s=Sum("amount"))["s"]
                    or Decimal("0.00")
                )
                label = timezone.datetime(year, month, 1).strftime("%b %y")
                series.append({
                    "label": label,
                    "revenue": float(rev),
                    "expense": float(exp),
                })

        # Most liked food & drinks in selected period from OrderItem
        top_rows = list(
            OrderItem.objects.filter(order__in=completed_orders)
            .values("menu_item__id", "menu_item__name", "menu_item__category")
            .annotate(
                total_qty=Sum("quantity"),
                total_sales=Sum("unit_price"),
            )
            .order_by("-total_qty")[:8]
        )
        # Note: if unit_price is per-unit, compute accurate line revenue in Python
        item_stats = {}
        for oi in OrderItem.objects.filter(order__in=completed_orders).select_related("menu_item"):
            mid = oi.menu_item_id
            if mid not in item_stats:
                item_stats[mid] = {
                    "id": mid,
                    "name": oi.menu_item.name,
                    "category": (oi.menu_item.category or "ITEM").upper(),
                    "qty_sold": 0,
                    "revenue": 0.0,
                }
            item_stats[mid]["qty_sold"] += int(oi.quantity)
            item_stats[mid]["revenue"] += float(oi.unit_price) * int(oi.quantity)

        top_items = sorted(item_stats.values(), key=lambda x: (-x["qty_sold"], -x["revenue"]))[:6]

        return Response({
            "period": period,
            "cash_revenue": float(cash_rev),
            "online_revenue": float(online_rev),
            "gross_revenue": float(gross_rev),
            "total_expenses": float(total_expenses),
            "net_profit": float(net_profit),
            "margin_percent": margin_pct,
            "cash_percent": cash_pct,
            "online_percent": online_pct,
            "order_count": completed_orders.count(),
            "expense_count": expenses_qs.count(),
            "expense_breakdown": [
                {
                    "category": row["category"],
                    "total": float(row["total"] or 0),
                    "count": row["count"],
                }
                for row in expense_breakdown
            ],
            "series": series,
            "top_items": top_items,
        })