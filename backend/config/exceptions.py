from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status
from django.http import Http404
from django.core.exceptions import PermissionDenied, ValidationError as DjangoValidationError


def custom_exception_handler(exc, context):
    if isinstance(exc, DjangoValidationError):
        detail = exc.message_dict if hasattr(exc, 'message_dict') else exc.messages
        return Response({'detail': detail}, status=status.HTTP_400_BAD_REQUEST)
    response = exception_handler(exc, context)
    if response is None:
        return None
    # normalize common shapes minimally
    if isinstance(response.data, list):
        response.data = {'detail': response.data}
    elif isinstance(response.data, dict) and 'detail' not in response.data and 'non_field_errors' not in response.data:
        # keep field errors as-is (DRF standard), but ensure object
        pass
    return response
