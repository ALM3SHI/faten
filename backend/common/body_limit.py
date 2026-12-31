"""No request is read past a size nothing here needs: the server has little memory,
and a body that does not declare its length would otherwise be read whole."""

from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse

from common.errors import arabic_detail

# the largest upload is a 25 MB recording, inside a form
MAX_REQUEST_BYTES = 27 * 1024 * 1024


class BodyLimit:
    def __init__(self, app, limit: int = MAX_REQUEST_BYTES):
        self.app, self.limit = app, limit

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        declared = dict(scope["headers"]).get(b"content-length", b"")
        if declared.isdigit() and int(declared) > self.limit:
            refusal = JSONResponse({"detail": arabic_detail(413, "")}, status_code=413)
            return await refusal(scope, receive, send)
        read = 0

        async def counted():
            nonlocal read
            message = await receive()
            read += len(message.get("body", b""))
            if read > self.limit:
                raise HTTPException(status_code=413)
            return message

        await self.app(scope, counted, send)
