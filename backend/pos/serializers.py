from rest_framework import serializers
from .models import BakeryBatch, MenuItem, Order, OrderItem, ShopExpense, StaffShift, VoidRequest


class MenuItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuItem
        fields = "__all__"


class BakeryBatchSerializer(serializers.ModelSerializer):
    menu_item_name = serializers.CharField(source="menu_item.name", read_only=True)

    class Meta:
        model = BakeryBatch
        fields = "__all__"
        read_only_fields = ("remaining_qty", "created_by", "created_at")


class StaffShiftSerializer(serializers.ModelSerializer):
    staff_name = serializers.CharField(source="staff.username", read_only=True)
    cash_variance = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)

    class Meta:
        model = StaffShift
        fields = "__all__"
        read_only_fields = ("staff", "opened_at", "closed_at", "expected_cash", "expected_online", "is_open")


class OrderItemSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="menu_item.name", read_only=True)

    class Meta:
        model = OrderItem
        fields = ("id", "menu_item", "name", "quantity", "unit_price")


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    cashier_name = serializers.CharField(source="cashier.username", read_only=True)

    class Meta:
        model = Order
        fields = "__all__"
        read_only_fields = ("bill_number", "shift", "cashier", "total_amount", "created_at")


class VoidRequestSerializer(serializers.ModelSerializer):
    requested_by_name = serializers.CharField(source="requested_by.username", read_only=True)

    class Meta:
        model = VoidRequest
        fields = "__all__"
        read_only_fields = ("requested_by", "status", "reviewed_by", "created_at", "reviewed_at")


class ShopExpenseSerializer(serializers.ModelSerializer):
    recorded_by_name = serializers.CharField(source="recorded_by.username", read_only=True)

    class Meta:
        model = ShopExpense
        fields = "__all__"
        read_only_fields = ("recorded_by",)