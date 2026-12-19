"""
Optional MariaDB test settings.

SAFETY:
- Uses the same configured MariaDB server but points Django's TEST database name
  to a dedicated pre-created database (default: test_mu_smartpath_db).
- Do NOT point TEST.NAME at the development database.
- Intended for: python manage.py test --settings=config.test_settings_mariadb --keepdb

This file does not create databases or change privileges.
A database administrator must create/grant the dedicated test database first.
"""
from .settings import *  # noqa

import os

TEST_DB_NAME = os.getenv("DB_TEST_NAME", "test_mu_smartpath_db")
DEV_DB_NAME = os.getenv("DB_NAME")

if not TEST_DB_NAME or TEST_DB_NAME == DEV_DB_NAME:
    raise RuntimeError("DB_TEST_NAME must be set to a dedicated test database different from DB_NAME.")

DATABASES["default"]["TEST"] = {
    "NAME": TEST_DB_NAME,
    # Keep MariaDB behavior aligned with project defaults.
    "CHARSET": "utf8mb4",
}

PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_THROTTLE_CLASSES": [],
    "DEFAULT_THROTTLE_RATES": {},
}
