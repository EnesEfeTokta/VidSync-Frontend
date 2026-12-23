import axios from "axios";

const API_URL = `${import.meta.env.VITE_API_URL}/api`;

const askChatbot = async (query: string, token: string): Promise<string> => {
  const response = await axios.post<{ response: string }>(
    `${API_URL}/ai/chatbot`,
    { query },
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );
  return response.data.response;
};

export const aiService = {
  askChatbot,
};
