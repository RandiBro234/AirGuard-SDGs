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
    mean_absolute_error,
    r2_score,
    root_mean_squared_error,
)

DATA_PATH = Path("data/data_gabungan/airguard_preprocessed.csv")
MODEL_PATH = Path("models/airguard_reg_h2.joblib")

FITUR = [
    "latitude", "longitude", "elevasi_m", "luas_km2", "penduduk",
    "pm2_5", "pm10", "carbon_monoxide", "nitrogen_dioxide", "sulphur_dioxide", "ozone",
    "pm2_5_lag_1", "pm2_5_lag_2", "pm2_5_lag_3", "pm2_5_lag_7", "pm2_5_lag_14",
    "pm2_5_rolling_3", "pm2_5_rolling_7", "pm2_5_rolling_14",
    "tahun", "bulan", "hari_dalam_minggu", "hari_dalam_tahun", "akhir_pekan",
]

LABELS = ["Baik (Aman)", "Sedang (Waspada)", "Tidak Sehat (Bahaya)"]

def map_kelas(vals):
    return np.where(vals <= 15.0, LABELS[0], np.where(vals <= 55.0, LABELS[1], LABELS[2]))

def eval_reg(y_true, y_pred):
    return {
        "mae": mean_absolute_error(y_true, y_pred),
        "rmse": root_mean_squared_error(y_true, y_pred),
        "r2": r2_score(y_true, y_pred),
        "bias": float(np.mean(y_pred - y_true)),
    }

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

    train = df[df["tanggal"] < "2025-01-01"]
    val = df[(df["tanggal"] >= "2025-01-01") & (df["tanggal"] < "2026-01-01")]
    test = df[df["tanggal"] >= "2026-01-01"]

    X_tr, y_tr = train[FITUR], train["target_pm2_5_h2"]
    X_va, y_va = val[FITUR], val["target_pm2_5_h2"]
    X_te, y_te = test[FITUR], test["target_pm2_5_h2"]

    best_obj, best_model, best_val = None, None, None
    for obj in ["regression", "regression_l1"]:
        m = lgb.LGBMRegressor(
            objective=obj,
            n_estimators=1000,
            learning_rate=0.03,
            num_leaves=63,
            subsample_for_bin=50000,
            colsample_bytree=0.8,
            subsample=0.8,
            random_state=42,
            n_jobs=-1,
            verbose=-1,
        )
        m.fit(
            X_tr, y_tr,
            eval_set=[(X_va, y_va)],
            callbacks=[lgb.early_stopping(50, verbose=False)],
        )
        val_pred = np.clip(m.predict(X_va), 0, None)
        res = eval_reg(y_va, val_pred)
        print(f"VAL [{obj}] best_iter={m.best_iteration_} MAE={res['mae']:.4f} RMSE={res['rmse']:.4f} R2={res['r2']:.4f}")
        if best_val is None or res["mae"] < best_val["mae"]:
            best_obj, best_model, best_val = obj, m, res

    pred_te = np.clip(best_model.predict(X_te), 0, None)
    m_te = eval_reg(y_te, pred_te)
    m_pers = eval_reg(y_te, test["pm2_5"].values)
    m_roll7 = eval_reg(y_te, test["pm2_5_rolling_7"].values)

    print(f"\nBEST OBJECTIVE: {best_obj}")
    print(f"TEST Regresi H+2 : MAE={m_te['mae']:.4f} RMSE={m_te['rmse']:.4f} R2={m_te['r2']:.4f} Bias={m_te['bias']:.4f}")
    print(f"TEST Persistence : MAE={m_pers['mae']:.4f} RMSE={m_pers['rmse']:.4f} R2={m_pers['r2']:.4f}")
    print(f"TEST Rolling-7   : MAE={m_roll7['mae']:.4f} RMSE={m_roll7['rmse']:.4f} R2={m_roll7['r2']:.4f}")

    y_true_cls = map_kelas(y_te.values)
    y_pred_cls = map_kelas(pred_te)
    print(f"\nMAPPED KLASIFIKASI TEST H+2 (3 kelas: <=15, 15-55, >55)")
    print(f"Accuracy          : {accuracy_score(y_true_cls, y_pred_cls):.4f}")
    print(f"Balanced Accuracy : {balanced_accuracy_score(y_true_cls, y_pred_cls):.4f}")
    print(f"Macro F1          : {f1_score(y_true_cls, y_pred_cls, average='macro'):.4f}")
    print("\nClassification Report:")
    print(classification_report(y_true_cls, y_pred_cls, labels=LABELS, digits=4))
    print("Confusion Matrix (rows=actual, cols=pred):")
    print(pd.DataFrame(confusion_matrix(y_true_cls, y_pred_cls, labels=LABELS), index=LABELS, columns=LABELS))

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    bundle = {
        "model": best_model,
        "fitur": FITUR,
        "horizon": 2,
        "nama_model": f"LightGBM Regressor H+2 ({best_obj})",
        "metrics_test": m_te,
    }
    joblib.dump(bundle, MODEL_PATH)
    loaded = joblib.load(MODEL_PATH)
    assert np.allclose(np.clip(loaded["model"].predict(X_te[loaded["fitur"]]), 0, None), pred_te)
    print(f"\nSaved & verified: {MODEL_PATH}")

if __name__ == "__main__":
    main()
