"""A finished film is handed to the translation script (phase1218)."""

from __future__ import annotations

import worker


def test_the_cut_is_named_and_the_worker_does_not_wait(monkeypatch, tmp_path):
    asked = []
    monkeypatch.setattr(worker, "TRANSLATE_LOG", tmp_path / "translate.log")
    monkeypatch.setattr(worker.subprocess, "Popen", lambda args, **kw: asked.append((args, kw)))
    worker.translate_film("cut-1")
    [(args, kw)] = asked
    assert args[-2:] == ["--film", "cut-1"]
    assert "--apply" in args
    assert kw["start_new_session"] is True


def test_a_failure_to_start_is_not_the_films(monkeypatch, tmp_path, capsys):
    def missing(*_args, **_kw):
        raise FileNotFoundError("pnpm")

    monkeypatch.setattr(worker, "TRANSLATE_LOG", tmp_path / "translate.log")
    monkeypatch.setattr(worker.subprocess, "Popen", missing)
    worker.translate_film("cut-1")
    assert "not translated" in capsys.readouterr().out
