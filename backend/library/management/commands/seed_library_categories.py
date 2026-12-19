from django.core.management.base import BaseCommand
from library.services import ensure_default_categories, REQUIRED_CATEGORIES


class Command(BaseCommand):
    help = "Seed required library material categories"

    def handle(self, *args, **options):
        ensure_default_categories()
        self.stdout.write(self.style.SUCCESS(f"Ensured categories: {', '.join(REQUIRED_CATEGORIES)}"))
