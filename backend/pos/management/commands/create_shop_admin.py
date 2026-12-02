from django.core.management.base import BaseCommand
from pos.models import User


class Command(BaseCommand):
    help = "Create or promote a custom Shop Owner (ADMIN) account for Parunthumpara POS"

    def add_arguments(self, parser):
        parser.add_argument("--username", required=True)
        parser.add_argument("--password", required=True)
        parser.add_argument("--name", default="Shop Owner")
        parser.add_argument("--email", default="")

    def handle(self, *args, **options):
        username = options["username"].strip()
        password = options["password"]
        full_name = options["name"].strip()
        email = options["email"].strip()

        user, created = User.objects.get_or_create(
            username=username,
            defaults={"email": email, "full_name": full_name, "role": "ADMIN", "is_staff": True},
        )
        user.role = "ADMIN"
        user.is_staff = True
        user.is_active = True
        if full_name:
            user.full_name = full_name
        if email:
            user.email = email
        user.set_password(password)
        user.save()

        action = "Created" if created else "Updated"
        self.stdout.write(self.style.SUCCESS(f"{action} custom ADMIN account: {username}"))