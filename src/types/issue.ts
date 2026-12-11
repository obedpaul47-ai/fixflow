export type Category = 'maintenance' | 'security';
export type Severity = 'low' | 'medium' | 'high';
export type Status = 'reported' | 'verified' | 'dispatched' | 'resolved';
export type NavTab = 'dashboard' | 'mine' | 'map' | 'settings';

export type Issue = {
  id: string;
  reporter: string;
  category: Category;
  title: string;
  description: string;
  severity: Severity;
  status: Status;
  lat: number;
  lng: number;
  image_url: string | null;
  ai_summary: string | null;
  ai_confidence: number | null;
  created_at: string;
};

export const STEPS: Status[] = ['reported', 'verified', 'dispatched', 'resolved'];
