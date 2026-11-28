from types import SimpleNamespace
from unittest.mock import MagicMock

from fastapi.testclient import TestClient

import chat
import main


client = TestClient(main.app)


def test_chat_requires_api_key_when_no_default_or_user_key(monkeypatch):
    monkeypatch.setattr(chat, "default_client", None)

    response = client.post(
        "/chat",
        json={
            "message": "What is a variable?",
            "context": "Python Basics",
            "history": [],
        },
    )

    assert response.status_code == 400
    assert "Gemini API key is required" in response.json()["detail"]


def test_chat_uses_user_supplied_api_key_and_formats_history(monkeypatch):
    monkeypatch.setattr(chat, "default_client", None)

    mock_chat_session = MagicMock()
    mock_chat_session.send_message.return_value = SimpleNamespace(
        text="A variable stores a value."
    )

    mock_client = MagicMock()
    mock_client.chats.create.return_value = mock_chat_session

    client_factory = MagicMock(return_value=mock_client)
    monkeypatch.setattr(chat.genai, "Client", client_factory)

    response = client.post(
        "/chat",
        json={
            "message": "Give me an example",
            "context": "Python Basics",
            "history": [
                {"role": "user", "content": "Hi"},
                {"role": "assistant", "content": "Hello!"},
            ],
            "api_key": "  user-test-key-123  ",
        },
    )

    assert response.status_code == 200
    assert response.json() == {"reply": "A variable stores a value."}

    client_factory.assert_called_once_with(api_key="user-test-key-123")
    mock_client.chats.create.assert_called_once_with(
        model="gemini-3.5-flash-lite",
        history=[
            {"role": "user", "parts": [{"text": "Hi"}]},
            {"role": "model", "parts": [{"text": "Hello!"}]},
        ],
    )
    sent_prompt = mock_chat_session.send_message.call_args[0][0]
    assert "Python Basics" in sent_prompt
    assert "Student: Give me an example" in sent_prompt


def test_chat_returns_500_when_gemini_raises(monkeypatch):
    mock_client = MagicMock()
    mock_client.chats.create.side_effect = RuntimeError("Upstream failure")
    monkeypatch.setattr(chat.genai, "Client", MagicMock(return_value=mock_client))

    response = client.post(
        "/chat",
        json={
            "message": "Help",
            "context": "Math",
            "history": [],
            "api_key": "user-key",
        },
    )

    assert response.status_code == 500
    assert "Upstream failure" in response.json()["detail"]


def test_chat_validation_error_on_missing_fields():
    response = client.post("/chat", json={"message": "Missing fields"})
    assert response.status_code == 422


def test_cors_allows_origin_header():
    response = client.options(
        "/analytics",
        headers={
            "Origin": "https://projects.madan.me",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "*"
