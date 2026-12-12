export type Conversation = {
  id: string;
  peer: { name: string; photo: string | null; pro_id: string | null };
  subject: string;
  can_send: boolean;
  listing: {
    id: string; title: string; price: number; currency: string; photo: string | null;
    rooms?: number | null; area?: string | null; floor?: number | null; floors_total?: number | null;
    category_code?: string | null; category_label?: string; district_name?: string | null;
  } | null;
  can_share_contact: boolean;
  updated_at: string | null;
  unread_count: number;
  last_message?: string;
};

export type ChatMessage = {
  id: string;
  mine: boolean;
  text: string;
  kind: 'text' | 'image' | 'video' | 'audio' | 'file';
  filename: string;
  mime_type: string;
  created_at: string;
  read_at: string | null;
  attachment: string | null;
};

export type MessagePage = { conversation: Conversation; next: string | null; results: ChatMessage[] };

export const chatColors = {
  canvas: '#F4F1ED',
  incoming: '#F1F7FA',
  outgoing: '#086DF4',
  field: '#F2F3F3',
  text: '#202726',
  muted: '#64706D',
  white: '#FFFFFF',
  onBlue: '#E4F0FF',
} as const;
