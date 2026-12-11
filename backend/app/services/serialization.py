from datetime import date, datetime
from sqlalchemy.inspection import inspect


def serialize(obj):
    result = {c.key: getattr(obj, c.key) for c in inspect(obj).mapper.column_attrs}
    return {
        k: v.isoformat() if isinstance(v, (date, datetime)) else v
        for k, v in result.items()
    }
