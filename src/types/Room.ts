export interface Room {
    id: string;
    name: string;
    createdAt?: string;
    expiresAt?: string | null;
    isActive?: boolean;
    summary?: string | null;
}
