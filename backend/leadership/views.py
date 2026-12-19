from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from accounts.permissions import IsAdminOrReadOnly, has_role
from .models import LeadershipPosition, LeadershipAssignment, ClassRepresentativeAssignment
from .serializers import LeadershipPositionSerializer, LeadershipAssignmentSerializer, ClassRepresentativeAssignmentSerializer


class LeadershipPositionViewSet(viewsets.ModelViewSet):
    queryset = LeadershipPosition.objects.all()
    serializer_class = LeadershipPositionSerializer
    permission_classes = [IsAuthenticated, IsAdminOrReadOnly]


class LeadershipAssignmentViewSet(viewsets.ModelViewSet):
    serializer_class = LeadershipAssignmentSerializer
    permission_classes = [IsAuthenticated, IsAdminOrReadOnly]

    def get_queryset(self):
        qs = LeadershipAssignment.objects.select_related("user", "position").all()
        user = self.request.query_params.get("user")
        position = self.request.query_params.get("position")
        is_active = self.request.query_params.get("is_active")
        if user: qs = qs.filter(user_id=user)
        if position: qs = qs.filter(position_id=position)
        if is_active is not None: qs = qs.filter(is_active=str(is_active).lower()=="true")
        return qs


class ClassRepresentativeAssignmentViewSet(viewsets.ModelViewSet):
    serializer_class = ClassRepresentativeAssignmentSerializer
    permission_classes = [IsAuthenticated, IsAdminOrReadOnly]

    def get_queryset(self):
        qs = ClassRepresentativeAssignment.objects.select_related("user", "class_group", "academic_period").all()
        user = self.request.query_params.get("user")
        class_group = self.request.query_params.get("class_group")
        academic_period = self.request.query_params.get("academic_period")
        is_active = self.request.query_params.get("is_active")
        if user: qs = qs.filter(user_id=user)
        if class_group: qs = qs.filter(class_group_id=class_group)
        if academic_period: qs = qs.filter(academic_period_id=academic_period)
        if is_active is not None: qs = qs.filter(is_active=str(is_active).lower()=="true")
        # non-admins only see their own or their class group's CR? allow authenticated read
        return qs
