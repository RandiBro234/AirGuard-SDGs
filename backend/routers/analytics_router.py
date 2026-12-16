from fastapi import APIRouter, Query

from backend.routers.analytics import get_analitik, get_proyeksi, get_tren
from backend.schemas import AnalitikOut, ProyeksiOut, TrenLineOut

router = APIRouter(prefix="/api", tags=["analytics"])


@router.get("/proyeksi", response_model=ProyeksiOut)
def proyeksi(
    provinsi: str | None = Query(default=None),
    kode_kabkota: str | None = Query(default=None),
):
    return get_proyeksi(provinsi=provinsi, kode_kabkota=kode_kabkota)


@router.get("/analitik", response_model=AnalitikOut)
def analitik(
    provinsi: str | None = Query(default=None),
    kode_kabkota: str | None = Query(default=None),
):
    return get_analitik(provinsi=provinsi, kode_kabkota=kode_kabkota)


@router.get("/tren", response_model=TrenLineOut)
def tren(
    kode_kabkota: str | None = Query(default=None),
    provinsi: str | None = Query(default=None),
    days: int = Query(default=90, ge=7, le=365),
):
    return get_tren(kode_kabkota=kode_kabkota, provinsi=provinsi, days=days)
