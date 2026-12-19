from rest_framework import serializers
from .models import RegulationCategory, RegulationDocument, RegulationClause, RegulationBookmark, RegulationDocumentHistory
from .services import validate_regulation_file, can_manage_regs


class RegulationCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = RegulationCategory
        fields = ["id","name","description","is_active"]


class RegulationClauseSerializer(serializers.ModelSerializer):
    class Meta:
        model = RegulationClause
        fields = ["id","regulation_document","clause_number","heading","content","parent_clause","display_order","created_at","updated_at"]
        read_only_fields = ["created_at","updated_at"]


class RegulationDocumentHistorySerializer(serializers.ModelSerializer):
    actor_username = serializers.CharField(source="actor.username", read_only=True)
    class Meta:
        model = RegulationDocumentHistory
        fields = ["id","action","previous_status","new_status","reason","actor","actor_username","created_at"]


class RegulationDocumentSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    uploaded_by_username = serializers.CharField(source="uploaded_by.username", read_only=True)
    history = RegulationDocumentHistorySerializer(many=True, read_only=True)

    class Meta:
        model = RegulationDocument
        fields = [
            "id","title","document_code","category","category_name","description","document_file","original_filename","file_type","file_size",
            "version_number","issuing_authority","effective_date","expiry_date","publication_status","is_featured",
            "uploaded_by","uploaded_by_username","approved_by","approved_at","published_at","created_at","updated_at","history"
        ]
        read_only_fields = ["uploaded_by","approved_by","approved_at","published_at","publication_status","original_filename","file_type","file_size","created_at","updated_at","history"]

    def validate_document_file(self, f):
        validate_regulation_file(f)
        return f

    def create(self, validated_data):
        req = self.context["request"]
        if not can_manage_regs(req.user):
            raise serializers.ValidationError("Not allowed.")
        f = validated_data.get("document_file")
        if f:
            ext, ctype, size = validate_regulation_file(f)
            validated_data["original_filename"] = f.name
            validated_data["file_type"] = ctype
            validated_data["file_size"] = size
        validated_data["uploaded_by"] = req.user
        return super().create(validated_data)


class RegulationBookmarkSerializer(serializers.ModelSerializer):
    class Meta:
        model = RegulationBookmark
        fields = ["id","document","clause","created_at"]
        read_only_fields = ["id","created_at"]
