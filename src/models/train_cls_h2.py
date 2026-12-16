import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
from pathlib import Path
from sklearn.metrics import (
    accuracy_score,
    balanced_accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
)

DATA_PATH = Path("data/data_gabungan/airguard_preprocessed.csv")
MODEL_PATH = Path("models/airguard_cls_h2.joblib")

FITUR = [
    "latitude", "longitude", "elevasi_m", "luas_km2", "penduduk",
    "pm2_5", "pm10", "carbon_monoxide", "nitrogen_dioxide", "sulphur_dioxide", "ozone",
    "pm2_5_lag_1", "pm2_5_lag_2", "pm2_5_lag_3", "pm2_5_lag_7", "pm2_5_lag_14",
    "pm2_5_rolling_3", "pm2_5_rolling_7", "pm2_5_rolling_14",
    "tahun", "bulan", "hari_dalam_minggu", "hari_dalam_tahun", "akhir_pekan",
]

LABEL_MAP = {"Baik (Aman)": 0, "Sedang (Waspada)": 1, "Tidak Sehat (Bahaya)": 2}
LABEL_BALIK = {v: k for k, v in LABEL_MAP.items()}
LABELS = [LABEL_BALIK[i] for i in range(3)]


def map_kelas_kode(vals):
    return np.where(vals <= 15.0, 0, np.where(vals <= 55.0, 1, 2))


def main():
    df = pd.read_csv(DATA_PATH, parse_dates=["tanggal"])
    df = df.sort_values(["kode_kabkota", "tanggal"]).reset_index(drop=True)
    df["tahun"] = df["tanggal"].dt.year
    df["bulan"] = df["tanggal"].dt.month
    df["hari_dalam_minggu"] = df["tanggal"].dt.dayofweek
    df["hari_dalam_tahun"] = df["tanggal"].dt.dayofyear
    df["akhir_pekan"] = (df["hari_dalam_minggu"] >= 5).astype(int)

    g = df.groupby("kode_kabkota")
    df["target_pm2_5_h2"] = g["pm2_5"].shift(-2)
    valid_gap = (g["tanggal"].shift(-2) - df["tanggal"]) == pd.Timedelta(days=2)
    df = df[valid_gap].dropna(subset=FITUR + ["target_pm2_5_h2"])
    df["target_cls_h2"] = map_kelas_kode(df["target_pm2_5_h2"].values)

    train = df[df["tanggal"] < "2025-01-01"]
    val = df[(df["tanggal"] >= "2025-01-01") & (df["tanggal"] < "2026-01-01")]
    test = df[df["tanggal"] >= "2026-01-01"]

    X_tr, y_tr = train[FITUR], train["target_cls_h2"]
    X_va, y_va = val[FITUR], val["target_cls_h2"]
    X_te, y_te = test[FITUR], test["target_cls_h2"]

    model = lgb.LGBMClassifier(
        n_estimators=1000,
        learning_rate=0.03,
        num_leaves=63,
        class_weight="balanced",
        colsample_bytree=0.8,
        subsample=0.8,
        random_state=42,
        n_jobs=-1,
        verbose=-1,
    )
    model.fit(
        X_tr, y_tr,
        eval_set=[(X_va, y_va)],
        callbacks=[lgb.early_stopping(50, verbose=False)],
    )

    val_pred = model.predict(X_va)
    print(
        f"VAL [class_weight] best_iter={model.best_iteration_} "
        f"Acc={accuracy_score(y_va, val_pred):.4f} "
        f"BalAcc={balanced_accuracy_score(y_va, val_pred):.4f} "
        f"MacroF1={f1_score(y_va, val_pred, average='macro'):.4f}"
    )

    pred_te = model.predict(X_te)
    pers_te = map_kelas_kode(test["pm2_5"].values)
    print(
        f"\nTEST Persistence H+2 : Acc={accuracy_score(y_te, pers_te):.4f} "
        f"BalAcc={balanced_accuracy_score(y_te, pers_te):.4f} "
        f"MacroF1={f1_score(y_te, pers_te, average='macro'):.4f}"
    )
    print(
        f"TEST Klasifikasi H+2 : Acc={accuracy_score(y_te, pred_te):.4f} "
        f"BalAcc={balanced_accuracy_score(y_te, pred_te):.4f} "
        f"MacroF1={f1_score(y_te, pred_te, average='macro'):.4f}"
    )

    print("\nClassification Report:")
    print(classification_report(y_te, pred_te, target_names=LABELS, digits=4))
    print("Confusion Matrix (rows=actual, cols=pred):")
    print(pd.DataFrame(confusion_matrix(y_te, pred_te), index=LABELS, columns=LABELS))

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    bundle = {
        "model": model,
        "fitur": FITUR,
        "horizon": 2,
        "label_map": LABEL_MAP,
        "label_balik": LABEL_BALIK,
        "nama_model": "LightGBM | class weight (H+2)",
    }
    joblib.dump(bundle, MODEL_PATH, compress=3)
    loaded = joblib.load(MODEL_PATH)
    assert (loaded["model"].predict(X_te[loaded["fitur"]]) == pred_te).all()
    print(f"\nSaved & verified: {MODEL_PATH}")


if __name__ == "__main__":
    main()
