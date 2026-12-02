from django.contrib.auth import get_user_model
from rest_framework import serializers
from .models import BakeryBatch, MenuItem, Order, OrderItem, ShopExpense, StaffShift, VoidRequest

UserModel = get_user_model()


class StaffAccountSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = UserModel
        fields = ("id", "username", "full_name", "role", "counter_pin", "is_active", "password")
        read_only_fields = ("role",)

    def create(self, validated_data):
        raw_password = (
            validated_data.pop("password", "")
            or validated_data.get("counter_pin")
            or "1234"
        )
        return UserModel.objects.create_user(
            username=validated_data["username"],
            password=raw_password,
            full_name=validated_data.get("full_name", ""),
            counter_pin=validated_data.get("counter_pin", ""),
            is_active=validated_data.get("is_active", True),
            role="USER",
        )

    def update(self, instance, validated_data):
        raw_password = validated_data.pop("password", "")
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        if raw_password:
            instance.set_password(raw_password)
        instance.save()
        return instance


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