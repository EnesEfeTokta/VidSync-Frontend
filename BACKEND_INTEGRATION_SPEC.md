# VidSync Frontend → Backend Teknik Entegrasyon Dokümanı

Bu doküman, `VidSync-Frontend` uygulamasının beklediği tüm REST API uç noktalarını, veri modellerini (DTO), SignalR hub sözleşmelerini, WebRTC sinyalleşme akışını, sunucu telemetri/AI model yönetimi kontratlarını ve CORS/HTTPS gereksinimlerini backend geliştirici veya AI ajanı için eksiksiz şekilde tanımlar.

---

## 1. Ortam Değişkenleri ve Bağlantı Yapısı

Frontend temel URL'yi `.env` dosyasından alır:
- `VITE_API_URL`: Backend ana adresi (ör. `http://localhost:5123` veya HTTPS aktifse `https://localhost:7123`).
- `VITE_USE_MOCK`: `false` yapıldığında tüm istekler gerçek backend API'sine ve SignalR hub'larına gider.

### HTTP Kimlik Doğrulama Başlığı
[api.ts](file:///c:/Users/yaren/VidSync-Frontend/src/services/api.ts) tüm REST isteklerinde şu başlıkları gönderir:
- `Content-Type: application/json` (body varsa)
- `Authorization: Bearer <authToken>` (`localStorage.getItem('authToken')`)
- Hata durumlarında (`!response.ok`) backend'in JSON gövdesinde `{ "message": "..." }` döndürmesi beklenir; frontend bu mesajı doğrudan kullanıcıya gösterir.

### CORS ve HTTPS Gereksinimi
Frontend geliştirme sunucusu `vite-plugin-mkcert` ile HTTPS üzerinde çalışmaktadır:
- `https://localhost:3000`
- `https://192.168.1.106:3000`

> [!IMPORTANT]
> Backend CORS politikasında yukarıdaki origin'lere (`AllowCredentials()` dahil, çünkü `@microsoft/signalr` negotiate/WebSocket bağlantısı kullanır) izin verilmelidir.

---

## 2. Veri Modelleri (TypeScript → Backend DTO Karşılıkları)

Kaynak: [index.ts](file:///c:/Users/yaren/VidSync-Frontend/src/types/index.ts), [roomService.ts](file:///c:/Users/yaren/VidSync-Frontend/src/services/roomService.ts)

### `User`
```json
{
  "id": "string",
  "firstName": "string",
  "middleName": "string",
  "lastName": "string",
  "email": "string",
  "profilePicture": "string"
}
```

### `AuthResponse`
```json
{
  "user": { "...User" },
  "token": "string (JWT)"
}
```

### `Room`
```json
{
  "id": "string",
  "name": "string",
  "createdAt": "ISO-8601 string (optional)",
  "expiresAt": "ISO-8601 string | null (optional)",
  "isActive": "boolean (optional, false ise oda kapalı kabul edilir)",
  "summary": "string | null (optional)"
}
```

### `Participant`
```json
{
  "id": "string",
  "firstName": "string"
}
```

### `ChatMessage`
```json
{
  "id": "string",
  "content": "string",
  "sentAt": "ISO-8601 string",
  "senderId": "string",
  "senderName": "string",
  "roomId": "string"
}
```

### `TranscriptSegment`
```json
{
  "id": "string",
  "roomId": "string",
  "speakerId": "string",
  "text": "string",
  "language": "string (ör. tr-TR, en-US)",
  "spokenAt": "ISO-8601 string",
  "speakerName": "string"
}
```

### `ServerStats` (On-Premise Cloud Telemetri)
```json
{
  "cpuPercent": 26,
  "gpuPercent": 30,
  "ramPercent": 34,
  "activeStreams": 4,
  "maxStreams": 16,
  "overallLoad": 30,
  "nodeName": "On-Premise Cloud Node #01",
  "updatedAt": "ISO-8601 string"
}
```

### Desteklenen AI Model ID'leri
Frontend şu 4 model ID'sini kullanır (`AIModelOption['id']`):
- `"p3"` — P3 (Phi-3 Mini 3.8B, Düşük kaynak / Eco)
- `"gemma"` — Gemma 2 (2B, Orta performans)
- `"qwen"` — Qwen 2.5 (7B, Orta-Yüksek performans)
- `"glm"` — GLM-4 (9B, Yüksek performans)

---

## 3. REST API Uç Noktaları

### 3.1. Kimlik Doğrulama (`/api/auth`)
Kaynak: [authService.ts](file:///c:/Users/yaren/VidSync-Frontend/src/services/authService.ts)

| İşlem | Metot & Yol | İstek Gövdesi | Yanıt |
| :--- | :--- | :--- | :--- |
| Giriş | `POST /api/auth/login` | `{ "email": "string", "password": "string" }` | `AuthResponse` |
| Kayıt | `POST /api/auth/register` | `{ "firstName": "string", "middleName": "string", "lastName": "string", "email": "string", "password": "string" }` | `AuthResponse` |
| Mevcut Kullanıcı | `GET /api/auth/me` | — (Bearer Token zorunlu) | `User` |

---

### 3.2. Odalar ve Toplantı Yönetimi (`/api/rooms`)
Kaynak: [roomService.ts](file:///c:/Users/yaren/VidSync-Frontend/src/services/roomService.ts)

| İşlem | Metot & Yol | İstek Gövdesi | Yanıt |
| :--- | :--- | :--- | :--- |
| Oda Listesi | `GET /api/rooms` | — | `Room[]` |
| Oda Detayı | `GET /api/rooms/{roomId}` | — | `Room` |
| Oda Oluştur | `POST /api/rooms` | `{ "name": "string", "expiresAt"?: "ISO-8601 string \| null" }` | `Room` |
| Oda Aç / Kapat | `PATCH /api/rooms/{roomId}/status` | `{ "isActive": boolean }` | `200` / `204` |
| Oda Sil | `DELETE /api/rooms/{roomId}` | — | `200` / `204` |
| Oda Mesajları | `GET /api/rooms/{roomId}/messages` | — | `ChatMessage[]` |
| Oda Transkriptleri | `GET /api/rooms/{roomId}/transcripts` | — | `TranscriptSegment[]` |
| AI Toplantı Özeti | `POST /api/rooms/{roomId}/summarize` | `{ "modelId"?: "p3" \| "gemma" \| "qwen" \| "glm" }` | `200` / `204` |

> [!NOTE]
> `toggleRoomActive` ve `deleteRoom` çağrılarından sonra frontend güncel listeyi almak için tekrar `GET /api/rooms` isteği atmaktadır.

---

### 3.3. AI Chatbot (`/api/ai`)
Kaynak: [aiService.ts](file:///c:/Users/yaren/VidSync-Frontend/src/services/aiService.ts)

| İşlem | Metot & Yol | İstek Gövdesi | Yanıt |
| :--- | :--- | :--- | :--- |
| Chatbot Sorusu | `POST /api/ai/chatbot` | `{ "query": "string" }` | `{ "response": "string" }` |

---

### 3.4. On-Premise Sunucu Telemetrisi & AI Model Yönetimi (`/api/system`)
Kaynak: [roomService.ts](file:///c:/Users/yaren/VidSync-Frontend/src/services/roomService.ts), [DashboardPage.tsx](file:///c:/Users/yaren/VidSync-Frontend/src/pages/DashboardPage/DashboardPage.tsx)

> [!IMPORTANT]
> Bu uç noktalar yeni eklenen Dashboard ve Toplantı İçi AI Model Seçici özelliklerinin gerçek backend ile çalışması için backend tarafında implemente edilmelidir.

| İşlem | Metot & Yol | İstek Gövdesi | Yanıt |
| :--- | :--- | :--- | :--- |
| Sunucu Yoğunluğu | `GET /api/system/server-stats` | — | `ServerStats` |
| Kurulu Modeller | `GET /api/system/models` | — | `("p3" \| "gemma" \| "qwen" \| "glm")[]` |
| Model Kur | `POST /api/system/models/{modelId}/install` | — | Güncel kurulu model ID dizisi (`string[]`) |
| Model Kaldır | `DELETE /api/system/models/{modelId}` | — | Güncel kurulu model ID dizisi (`string[]`) |

**Model Önerisi Mantığı:**
Frontend `overallLoad` değerine göre kurulu modeller arasından şu öncelikle öneri yapar:
- `overallLoad >= 75`: `"p3"` (Düşük kaynak tüketimi)
- `60 <= overallLoad < 75`: `"gemma"`
- `45 <= overallLoad < 60`: `"qwen"`
- `overallLoad < 45`: `"glm"` (Yüksek kalite, max 9B)

---

## 4. SignalR Hub Sözleşmeleri

Her iki hub bağlantısı da `@microsoft/signalr` kullanır ve JWT token'ı `accessTokenFactory` üzerinden (`?access_token=...` query parametresi / Bearer) gönderir.

### 4.1. İletişim ve WebRTC Sinyalleşme Hub'ı (`/communicationhub`)
Kaynak: [signalrService.ts](file:///c:/Users/yaren/VidSync-Frontend/src/services/signalrService.ts), [webRtcService.ts](file:///c:/Users/yaren/VidSync-Frontend/src/services/webRtcService.ts), [RoomPage.tsx](file:///c:/Users/yaren/VidSync-Frontend/src/pages/RoomPage/RoomPage.tsx)

**Client → Server (`invoke`):**
- `joinRoom(roomId: string)`
- `leaveRoom(roomId: string)`
- `sendMessage(content: string)`
- `sendOffer(targetUserId: string, serializedOffer: string)` — `JSON.stringify({ type, sdp })`
- `sendAnswer(callerId: string, serializedAnswer: string)` — `JSON.stringify({ type, sdp })`
- `sendIceCandidate(targetUserId: string, serializedCandidate: string)` — `JSON.stringify(candidate.toJSON())`

**Server → Client (`on`):**
- `existingParticipants(users: Participant[])` — Odaya yeni girene mevcut katılımcıları döner.
- `userJoined(user: Participant)` — Odadaki diğer kullanıcılara yeni katılanı bildirir.
- `userLeft(userId: string)` — Odadan ayrılan kullanıcı ID'sini bildirir.
- `receiveMessage(message: ChatMessage)` — Odadaki herkese yeni sohbet mesajını iletir.
- `receiveOffer(callerId: string, serializedOffer: string)`
- `receiveAnswer(callerId: string, serializedAnswer: string)`
- `receiveIceCandidate(callerId: string, candidateString: string)`

---

### 4.2. Canlı Transkripsiyon Hub'ı (`/transcriptionhub`)
Kaynak: [transcriptionService.ts](file:///c:/Users/yaren/VidSync-Frontend/src/services/transcriptionService.ts)

**Client → Server (`invoke`):**
- `JoinSession(sessionId: string)`
- `LeaveSession(sessionId: string)`
- `TranscribeAudio(sessionId: string, bytes: number[], language: string)`
  - Ses formatı: `audio/webm;codecs=opus` (veya `audio/webm`), 4 saniyelik parçalar halinde `number[]` (`Uint8Array`) olarak gönderilir.
  - `language`: `"tr-TR"` veya `"en-US"`.

**Server → Client (`on`):**
- `ReceiveTranscript(text: string, isFinal: boolean, speakerInfo: SpeakerInfo)`
  - `SpeakerInfo`: `{ "speakerId": "string", "speakerName": "string", "spokenAt": "ISO-8601 string" }`
  - Frontend `isFinal === true` ve `text.trim() !== ""` olan parçaları AI Notları listesine ve canlı altyazı bandına ekler.

---

## 5. Backend AI Ajanı İçin Kontrol Listesi

1. **Auth & Rooms:** Mevcut `/api/auth/*` ve `/api/rooms/*` uç noktalarına ek olarak oda kapatma (`PATCH /api/rooms/{roomId}/status`) ve oda silme (`DELETE /api/rooms/{roomId}`) uç noktalarını doğrulayın.
2. **Summarize Model Parametresi:** `POST /api/rooms/{roomId}/summarize` gövdesindeki opsiyonel `modelId` (`p3 | gemma | qwen | glm`) alanını okuyup ilgili yerel LLM'e yönlendirin.
3. **System Telemetry & Models:** `GET /api/system/server-stats`, `GET /api/system/models`, `POST /api/system/models/{modelId}/install` ve `DELETE /api/system/models/{modelId}` uç noktalarını yukarıdaki şemaya uygun ekleyin.
4. **SignalR & CORS:** `/communicationhub` ve `/transcriptionhub` için `https://localhost:3000` (ve LAN IP) origin'lerine CORS + `AllowCredentials` açın, JWT query string doğrulamasını (`access_token`) aktif tutun.
