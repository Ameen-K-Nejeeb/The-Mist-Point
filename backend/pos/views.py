from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def current_user_profile(request):
    return Response({
        "id": request.user.id,
        "username": request.user.username,
        "role": request.user.role,
    })