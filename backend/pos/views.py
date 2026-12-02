from decimal import Decimal
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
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
    queryset = User.objects.filter(role="USER").order_by("username")
    serializer_class = StaffAccountSerializer
    permission_classes = [IsAdminRole]


class MenuItemViewSet(viewsets.ModelViewSet):
    queryset = MenuItem.objects.filter(is_active=True).order_by("category", "name")
    serializer_class = MenuItemSerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsStaffOrAdmin()]
        return [IsAdminRole()]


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


class StaffShiftViewSet(viewsets.ModelViewSet):
    queryset = StaffShift.objects.all().order_by("-opened_at")
    serializer_class = StaffShiftSerializer
    permission_classes = [IsStaffOrAdmin]

    @action(detail=False, methods=["post"])
    def open_shift(self, request):
        existing = StaffShift.objects.filter(staff=request.user, is_open=True).first()
        if existing:
            return Response(StaffShiftSerializer(existing).data)
        shift = StaffShift.objects.create(
            staff=request.user,
            opening_cash=Decimal(str(request.data.get("opening_cash", "0"))),
        )
        return Response(StaffShiftSerializer(shift).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def blind_close(self, request, pk=None):
        shift = self.get_object()
        declared = Decimal(str(request.data.get("declared_closing_cash", "0")))
        shift.declared_closing_cash = declared
        shift.closed_at = timezone.now()
        shift.is_open = False
        shift.save()
        if request.user.role == "ADMIN":
            return Response(StaffShiftSerializer(shift).data)
        return Response({"status": "Shift closed and submitted for owner audit."})


class OrderViewSet(viewsets.ModelViewSet):
    queryset = Order.objects.all().order_by("-created_at")
    serializer_class = OrderSerializer
    permission_classes = [IsStaffOrAdmin]
    http_method_names = ["get", "post"]

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        shift = StaffShift.objects.filter(staff=request.user, is_open=True).first()
        if not shift:
            return Response({"error": "Open a shift before billing."}, status=400)

        items_payload = request.data.get("items", [])
        payment_mode = request.data.get("payment_mode")
        if payment_mode not in ("CASH", "ONLINE") or not items_payload:
            return Response({"error": "Valid payment_mode (CASH/ONLINE) and items required."}, status=400)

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
    permission_classes = [IsStaffOrAdmin]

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
        completed = Order.objects.filter(status="COMPLETED")
        cash_rev = (
            completed.filter(payment_mode="CASH").aggregate(s=Sum("total_amount"))["s"]
            or Decimal("0.00")
        )
        online_rev = (
            completed.filter(payment_mode="ONLINE").aggregate(s=Sum("total_amount"))["s"]
            or Decimal("0.00")
        )
        gross_rev = cash_rev + online_rev
        total_expenses = ShopExpense.objects.aggregate(s=Sum("amount"))["s"] or Decimal("0.00")
        net_profit = gross_rev - total_expenses
        margin_pct = round((net_profit / gross_rev) * 100, 1) if gross_rev > 0 else 0

        return Response({
            "cash_revenue": cash_rev,
            "online_revenue": online_rev,
            "gross_revenue": gross_rev,
            "total_expenses": total_expenses,
            "net_profit": net_profit,
            "margin_percent": margin_pct,
        })