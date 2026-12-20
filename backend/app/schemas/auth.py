from pydantic import BaseModel


class OTPRequest(BaseModel):
    username: str
    email: str


class OTPResetConfirm(BaseModel):
    username: str
    otp: str
    new_password: str
