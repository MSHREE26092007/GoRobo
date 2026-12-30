export interface UserProfile {
  id: string
  email: string
  full_name: string | null
  avatar_url: string | null
  created_at: string
  updated_at?: string
  role?: "customer" | "delivery_agent" | "admin"
}

export interface MarketingSubscriber {
  id: string
  user_id: string | null
  email: string
  full_name: string | null
  subscribed_at: string
  marketing_opt_in: boolean
  tags?: string[]
}
