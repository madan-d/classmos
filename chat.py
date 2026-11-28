from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional
import os
from google import genai
from dotenv import load_dotenv

router = APIRouter()

# Load optional fallback env variables
load_dotenv(os.path.join(os.getcwd(), ".env.local"))
default_api_key = os.environ.get("GEMINI_API_KEY", "").strip()
default_client = genai.Client(api_key=default_api_key) if default_api_key else None

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    message: str
    context: str
    history: List[ChatMessage]
    api_key: Optional[str] = None

class ChatResponse(BaseModel):
    reply: str

@router.post("/chat", response_model=ChatResponse)
async def chat_with_tutor(request: ChatRequest):
    user_api_key = (request.api_key or "").strip()
    active_client = genai.Client(api_key=user_api_key) if user_api_key else default_client

    if not active_client:
        raise HTTPException(
            status_code=400,
            detail="Gemini API key is required. Please enter your own Gemini API key in the app."
        )

    try:
        
        system_instruction = (
            "You are a helpful, encouraging, and clear AI Tutor for a student. "
            f"Here is the context of the course they are currently studying: {request.context}. "
            "Your goal is to explain concepts simply, give hints when they struggle, and be highly supportive. "
            "Keep your answers concise and formatted with markdown."
        )
        
        formatted_history = []
        for msg in request.history:
            role = "user" if msg.role == "user" else "model"
            formatted_history.append({"role": role, "parts": [{"text": msg.content}]})
            
        chat_session = active_client.chats.create(model='gemini-3.5-flash-lite', history=formatted_history)
        
        # Inject the system instruction as context for the latest message behind the scenes
        prompt = f"[System Instructions: {system_instruction}]\n\nStudent: {request.message}"
        response = chat_session.send_message(prompt)
        
        return {"reply": response.text}
    except Exception as e:
        print(f"Error in chat endpoint: {e}")
        raise HTTPException(status_code=500, detail=str(e))
