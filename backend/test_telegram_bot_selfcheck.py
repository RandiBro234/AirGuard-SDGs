"""Self-check untuk logika pesan & status broadcast Telegram.

Jalankan: python -m backend.test_telegram_bot_selfcheck
"""

from backend.telegram_bot import _compose_error_msg


def main() -> None:
    assert _compose_error_msg("sukses", 0, 1, None, None) is None
    assert (
        _compose_error_msg("sukses", 1, 3, "Forbidden: bot was blocked by the user", None)
        == "1/3 subscriber gagal: Forbidden: bot was blocked by the user"
    )
    assert (
        _compose_error_msg("gagal", 2, 2, "chat not found", None)
        == "Semua subscriber gagal (2): chat not found"
    )
    assert (
        _compose_error_msg("sukses", 1, 2, "chat not found", "Bad Request: chat not found")
        == "1/2 subscriber gagal: chat not found; Bad Request: chat not found"
    )
    assert (
        _compose_error_msg("gagal", 0, 0, None, "Belum ada subscriber GPS & TELEGRAM_CHAT_ID kosong")
        == "Belum ada subscriber GPS & TELEGRAM_CHAT_ID kosong"
    )
    assert (
        _compose_error_msg("gagal", 1, 1, None, None)
        == "Semua subscriber gagal (1): pesan ditolak Telegram"
    )
    print("telegram_bot selfcheck OK")


if __name__ == "__main__":
    main()
