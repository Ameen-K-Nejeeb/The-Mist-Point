from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    BakeryBatchViewSet,
    MenuItemViewSet,
    OrderViewSet,
    ShopExpenseViewSet,
    StaffAccountViewSet,
    StaffShiftViewSet,
    VoidRequestViewSet,
    current_user_profile,
)

router = DefaultRouter()
router.register(r"menu", MenuItemViewSet)
router.register(r"batches", BakeryBatchViewSet)
router.register(r"shifts", StaffShiftViewSet)
router.register(r"orders", OrderViewSet)
router.register(r"voids", VoidRequestViewSet)
router.register(r"expenses", ShopExpenseViewSet)
router.register(r"staff", StaffAccountViewSet, basename="staff")

urlpatterns = [
    path("me/", current_user_profile, name="current_user_profile"),
    path("", include(router.urls)),
]