from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models
from django.utils import timezone


class CustomUserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, username, email, password, **extra_fields):
        if not username:
            raise ValueError("The username must be set")
        email = self.normalize_email(email)
        user = self.model(username=username, email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        extra_fields.setdefault("role", "USER")
        return self._create_user(username, email, password, **extra_fields)

    def create_custom_admin(self, username, email=None, password=None, **extra_fields):
        extra_fields["role"] = "ADMIN"
        extra_fields["is_staff"] = True
        extra_fields["is_superuser"] = False
        return self._create_user(username, email, password, **extra_fields)

    def create_superuser(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", "ADMIN")
        return self._create_user(username, email, password, **extra_fields)


class User(AbstractUser):
    ROLE_CHOICES = (
        ("ADMIN", "Shop Owner (Admin)"),
        ("USER", "Counter Staff (User)"),
    )
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default="USER")
    full_name = models.CharField(max_length=120, blank=True)
    counter_pin = models.CharField(max_length=12, blank=True)

    objects = CustomUserManager()

    def __str__(self):
        return f"{self.username} [{self.role}]"

class MenuItem(models.Model):
    name = models.CharField(max_length=120)
    category = models.CharField(max_length=40, default="BAKERY")
    price = models.DecimalField(max_digits=8, decimal_places=2)
    est_unit_cost = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    image = models.ImageField(upload_to="menu_items/", null=True, blank=True)
    image_url = models.URLField(max_length=500, blank=True, null=True)
    track_batch_stock = models.BooleanField(default=False)
    current_stock = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    def save(self, *args, **kwargs):
        if self.category:
            self.category = self.category.strip().upper()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} (₹{self.price})"


class BakeryBatch(models.Model):
    menu_item = models.ForeignKey(MenuItem, on_delete=models.PROTECT, related_name="batches")
    batch_code = models.CharField(max_length=40)
    baked_qty = models.PositiveIntegerField()
    remaining_qty = models.PositiveIntegerField()
    wastage_qty = models.PositiveIntegerField(default=0)
    created_by = models.ForeignKey(User, on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)


class StaffShift(models.Model):
    staff = models.ForeignKey(User, on_delete=models.PROTECT, related_name="shifts")
    opened_at = models.DateTimeField(auto_now_add=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    opening_cash = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    declared_closing_cash = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    expected_cash = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    expected_online = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    is_open = models.BooleanField(default=True)

    @property
    def cash_variance(self):
        if self.declared_closing_cash is None:
            return None
        return self.declared_closing_cash - (self.opening_cash + self.expected_cash)


class Order(models.Model):
    PAYMENT_CHOICES = (
        ("CASH", "Pay Cash"),
        ("ONLINE", "Pay Online"),
    )
    STATUS_CHOICES = (
        ("COMPLETED", "Completed"),
        ("VOID_PENDING", "Void Requested"),
        ("VOIDED", "Voided (Admin Approved)"),
    )
    bill_number = models.CharField(max_length=30, unique=True)
    shift = models.ForeignKey(StaffShift, on_delete=models.PROTECT, related_name="orders")
    cashier = models.ForeignKey(User, on_delete=models.PROTECT)
    payment_mode = models.CharField(max_length=10, choices=PAYMENT_CHOICES)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default="COMPLETED")
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    cash_tendered = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    menu_item = models.ForeignKey(MenuItem, on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=8, decimal_places=2)


class VoidRequest(models.Model):
    STATUS_CHOICES = (
        ("PENDING", "Pending Admin Review"),
        ("APPROVED", "Approved"),
        ("REJECTED", "Rejected"),
    )
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="void_requests")
    requested_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="voids_requested")
    reason = models.TextField()
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default="PENDING")
    reviewed_by = models.ForeignKey(User, on_delete=models.PROTECT, null=True, blank=True, related_name="voids_reviewed")
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)


class ShopExpense(models.Model):
    EXPENSE_CATEGORY = (
        ("PULP", "Fruit Pulp & Fresh Fruits"),
        ("MILK", "Daily Milk & Dairy"),
        ("SUGAR", "Sugar & Sweeteners"),
        ("BAKERY", "Bakery Ingredients"),
        ("PACKAGING", "Cups, Straws & Boxes"),
        ("OPS", "Gas, Solar & Shop Ops"),
    )
    PAYMENT_CHOICES = (
        ("CASH", "Cash"),
        ("ONLINE", "Online / UPI"),
    )
    category = models.CharField(max_length=20, choices=EXPENSE_CATEGORY)
    title = models.CharField(max_length=120)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_mode = models.CharField(max_length=10, choices=PAYMENT_CHOICES)
    expense_date = models.DateField(default=timezone.now)
    recorded_by = models.ForeignKey(User, on_delete=models.PROTECT)
    notes = models.CharField(max_length=255, blank=True)