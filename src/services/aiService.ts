import { apiRequest } from "./api";
import { IS_MOCK_MODE, getMockChatbotReply } from "./mockData";

export const aiService = {
  askChatbot: async (query: string): Promise<string> => {
    if (IS_MOCK_MODE) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      return getMockChatbotReply(query);
    }
    const data = await apiRequest<{ response: string }>("/api/ai/chatbot", {
      method: "POST",
      body: JSON.stringify({ query }),
    });
    return data.response;
  },
};
