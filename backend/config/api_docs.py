from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView, SpectacularRedocView
from analytics_admin.permissions import IsAdminOnly

class AdminSpectacularAPIView(SpectacularAPIView):
    permission_classes = [IsAdminOnly]

class AdminSpectacularSwaggerView(SpectacularSwaggerView):
    permission_classes = [IsAdminOnly]

class AdminSpectacularRedocView(SpectacularRedocView):
    permission_classes = [IsAdminOnly]

# Register OpenAPI auth scheme for custom JWT cookie/header authenticator.
from drf_spectacular.extensions import OpenApiAuthenticationExtension

class CookieJWTAuthenticationScheme(OpenApiAuthenticationExtension):
    target_class = 'accounts.authentication.CookieJWTAuthentication'
    name = 'bearerAuth'

    def get_security_definition(self, auto_schema):
        return {
            'type': 'http',
            'scheme': 'bearer',
            'bearerFormat': 'JWT',
            'description': 'JWT access token in Authorization: Bearer <token>. Refresh token is handled via HttpOnly cookie on /api/v1/auth/* endpoints.'
        }
