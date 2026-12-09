from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Skout"
    timezone: str = "Africa/Lagos"
    database_path: str = "./data/outreach.db"
    database_url: str = ""
    cors_origins: str = ""

    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    gmail_credentials_file: str = "./data/credentials.json"
    gmail_token_file: str = "./data/token.json"
    sender_email: str = ""

    daily_pitch_limit: int = 50
    min_send_delay_seconds: int = 45
    max_send_delay_seconds: int = 90
    follow_up_days: int = 2
    poll_interval_minutes: int = 10

    telegram_bot_token: str = ""
    telegram_chat_id: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()