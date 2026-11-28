from types import SimpleNamespace
from unittest.mock import MagicMock

import pandas as pd
import pytest
from fastapi.testclient import TestClient

import main
import model


client = TestClient(main.app)


def test_generate_synthetic_data_shape_and_bounds():
    df = model.generate_synthetic_data(n=30)

    assert len(df) == 30
    assert list(df.columns) == ["id", "name", "total_accuracy", "streak", "xp"]
    assert df["total_accuracy"].between(30, 100).all()
    assert (df["streak"] >= 1).all()
    assert (df["xp"] >= 0).all()


def test_calculate_metrics_exact_formulas():
    df = pd.DataFrame(
        [
            {"id": "s1", "name": "Zero", "total_accuracy": 50.0, "streak": 0, "xp": 0},
            {"id": "s2", "name": "Capped", "total_accuracy": 100.0, "streak": 60, "xp": 1500},
        ]
    )

    result = model.calculate_metrics(df.copy())

    assert result.loc[0, "retention_rate"] == pytest.approx(35.0)
    assert result.loc[0, "elo"] == 800

    # Streak >= 30 caps normalized streak at 100 -> 100*0.7 + 100*0.3 = 100.0
    assert result.loc[1, "retention_rate"] == pytest.approx(100.0)
    # 800 + (100 - 50)*10 + 1500/100 = 800 + 500 + 15 = 1315
    assert result.loc[1, "elo"] == 1315


def test_classify_students_insufficient_data():
    df = pd.DataFrame(
        [
            {"id": f"s{i}", "name": f"S{i}", "total_accuracy": 80.0, "streak": 5, "xp": 500}
            for i in range(4)
        ]
    )
    df = model.calculate_metrics(df)

    out_df, status = model.classify_students(df)

    assert status == "insufficient_data"
    assert len(out_df) == 4


def test_classify_students_assigns_clusters_and_risk():
    df = model.generate_synthetic_data(n=40)
    df = model.calculate_metrics(df)

    out_df, status = model.classify_students(df)

    assert status == "success"
    assert set(out_df["category"]).issubset({"Top Performer", "Consistent Learner", "Needs Support"})
    assert out_df["is_at_risk"].dtype == bool

    mean_elos = out_df.groupby("category")["elo"].mean()
    assert mean_elos["Top Performer"] >= mean_elos["Consistent Learner"]
    assert mean_elos["Consistent Learner"] >= mean_elos["Needs Support"]


def test_analytics_endpoint_synthetic_fallback(monkeypatch):
    monkeypatch.setattr(model, "db", None)

    response = client.get("/analytics")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "success"
    assert payload["source"] == "synthetic"
    assert len(payload["students"]) == 500
    sample = payload["students"][0]
    assert set(sample.keys()) == {
        "id",
        "name",
        "totalAccuracy",
        "streak",
        "xp",
        "elo",
        "retention_rate",
        "category",
        "is_at_risk",
    }


def test_analytics_endpoint_synthetic_query_param_overrides_db(monkeypatch):
    fake_db = MagicMock()
    monkeypatch.setattr(model, "db", fake_db)

    response = client.get("/analytics?synthetic=true")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "success"
    assert payload["source"] == "synthetic"
    assert len(payload["students"]) == 500
    fake_db.collection.assert_not_called()


def _mock_firestore_db(docs_data):
    docs = []
    for idx, data in enumerate(docs_data):
        doc = SimpleNamespace(id=f"user_{idx}", to_dict=lambda d=data: d)
        docs.append(doc)

    query_mock = MagicMock()
    query_mock.stream.return_value = docs

    collection_mock = MagicMock()
    collection_mock.where.return_value = query_mock

    db_mock = MagicMock()
    db_mock.collection.return_value = collection_mock
    return db_mock


def test_analytics_endpoint_insufficient_firestore_students(monkeypatch):
    fake_db = _mock_firestore_db(
        [
            {"name": "Alice", "totalAccuracy": 90, "streak": 5, "xp": 400},
            {"name": "Bob", "totalAccuracy": 70, "streak": 2, "xp": 200},
        ]
    )
    monkeypatch.setattr(model, "db", fake_db)

    response = client.get("/analytics")

    assert response.status_code == 200
    assert response.json() == {"students": [], "status": "insufficient_data", "source": "firebase"}


def test_analytics_endpoint_with_firestore_students(monkeypatch):
    records = [
        {
            "name": f"Student {i}",
            "totalAccuracy": 40 + (i * 3),
            "streak": i % 15,
            "xp": i * 100,
        }
        for i in range(20)
    ]
    fake_db = _mock_firestore_db(records)
    monkeypatch.setattr(model, "db", fake_db)

    response = client.get("/analytics")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "success"
    assert payload["source"] == "firebase"
    assert len(payload["students"]) == 20
