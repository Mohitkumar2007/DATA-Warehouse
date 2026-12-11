import subprocess
from pathlib import Path
import pytest
from app.mining.engine import run_weka
from app.schemas.requests import MiningParameters
from app.core.config import settings


def test_subprocess_timeout_is_bounded_and_temporary_directory_cleaned(
    monkeypatch, tmp_path
):
    jar = tmp_path / "engine.jar"
    jar.write_bytes(b"test only - no Java is executed in this timeout fixture")
    monkeypatch.setattr(settings, "weka_jar", jar)
    observed = {}

    def timeout(args, **kwargs):
        observed.update(args=args, options=kwargs, directory=Path(args[7]).parent)
        assert kwargs["shell"] is False
        assert kwargs["timeout"] == settings.weka_timeout_seconds
        assert "-Xmx" in args[1]
        assert kwargs["env"]["WEKA_HOME"].startswith(str(Path(args[7]).parent))
        raise subprocess.TimeoutExpired(args, kwargs["timeout"])

    monkeypatch.setattr(subprocess, "run", timeout)
    with pytest.raises(RuntimeError, match="timeout"):
        run_weka(
            [{"product;not-a-shell-command", "Milk"}, {"Milk"}],
            "apriori",
            MiningParameters().model_dump(),
        )
    assert not observed["directory"].exists()
    assert "product;not-a-shell-command" not in observed["args"]
