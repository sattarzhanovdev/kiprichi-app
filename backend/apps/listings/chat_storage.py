from pathlib import Path

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.utils.deconstruct import deconstructible


@deconstructible
class ChatStorage(FileSystemStorage):
    @property
    def base_location(self):
        return str(Path(settings.CHAT_MEDIA_ROOT))

    def url(self, name):
        raise NotImplementedError("Chat attachments require authenticated downloads.")
