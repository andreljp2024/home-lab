export interface MaiaMessage {
  id: string;
  sender: 'user' | 'maia';
  content: string;
  timestamp: string;
  toolInvocations?: Array<{ toolName: string }>;
}

export interface UserSession {
  name: string;
  role: 'super_admin' | 'admin_sistema' | 'sindico' | 'morador';
}