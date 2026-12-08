from typing import Optional
from pydantic import BaseModel, EmailStr


class CampaignCreate(BaseModel):
    name: str
    project_summary: str
    value_proposition: str
    demo_link: Optional[str] = None
    follow_up_days: int = 2


class CampaignUpdate(BaseModel):
    name: Optional[str] = None
    project_summary: Optional[str] = None
    value_proposition: Optional[str] = None
    demo_link: Optional[str] = None
    follow_up_days: Optional[int] = None
    is_active: Optional[int] = None


class ProspectCreate(BaseModel):
    campaign_id: int
    full_name: Optional[str] = None
    email: EmailStr
    company_or_brand: Optional[str] = None
    notes: Optional[str] = None


class ManualReplyRequest(BaseModel):
    reply_body: str