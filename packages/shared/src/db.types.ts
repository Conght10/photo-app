
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "abuse_reports": {
                  Row: {
                    "claim_basis": string | null,"closed_at": string | null,"created_at": string,"detail": string | null,"handled_at": string | null,"handled_by": string | null,"id": string,"ip_hash": string | null,"reason": string,"reporter_contact": string | null,"reporter_id": string | null,"reporter_role": string | null,"resolution": string | null,"severity": string | null,"snapshot": NonNullable<Json>,"status": string,"target_id": string | null,"target_owner_id": string | null,"target_slug": string | null,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "claim_basis"?: string | null,"closed_at"?: string | null,"created_at"?: string,"detail"?: string | null,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"ip_hash"?: string | null,"reason": string,"reporter_contact"?: string | null,"reporter_id"?: string | null,"reporter_role"?: string | null,"resolution"?: string | null,"severity"?: string | null,"snapshot"?: NonNullable<Json>,"status"?: string,"target_id"?: string | null,"target_owner_id"?: string | null,"target_slug"?: string | null,"target_type"?: string
                  }
                  Update: {
                    "claim_basis"?: string | null,"closed_at"?: string | null,"created_at"?: string,"detail"?: string | null,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"ip_hash"?: string | null,"reason"?: string,"reporter_contact"?: string | null,"reporter_id"?: string | null,"reporter_role"?: string | null,"resolution"?: string | null,"severity"?: string | null,"snapshot"?: NonNullable<Json>,"status"?: string,"target_id"?: string | null,"target_owner_id"?: string | null,"target_slug"?: string | null,"target_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "abuse_reports_target_owner_id_fkey"
      columns: ["target_owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"app_secrets": {
                  Row: {
                    "key": string,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"value": string
                  }
                  Update: {
                    "key"?: string,"value"?: string
                  }
                  Relationships: [
                    
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor": string,"actor_id": string | null,"created_at": string,"data": NonNullable<Json>,"id": number,"reason": string | null,"subject_owner_id": string | null,"subject_user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor": string,"actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: never,"reason"?: string | null,"subject_owner_id"?: string | null,"subject_user_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor"?: string,"actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: never,"reason"?: string | null,"subject_owner_id"?: string | null,"subject_user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"availability_days": {
                  Row: {
                    "day": string,"first_free_at": string,"max_free_block_min": number,"owner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"first_free_at": string,"max_free_block_min": number,"owner_id": string
                  }
                  Update: {
                    "day"?: string,"first_free_at"?: string,"max_free_block_min"?: number,"owner_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "availability_days_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"availability_dirty": {
                  Row: {
                    "marked_at": string,"owner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "marked_at"?: string,"owner_id": string
                  }
                  Update: {
                    "marked_at"?: string,"owner_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "availability_dirty_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"availability_rules": {
                  Row: {
                    "end_time": string,"id": string,"owner_id": string,"start_time": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "end_time": string,"id"?: string,"owner_id"?: string,"start_time": string,"weekday": number
                  }
                  Update: {
                    "end_time"?: string,"id"?: string,"owner_id"?: string,"start_time"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "availability_rules_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"blocked_customers": {
                  Row: {
                    "created_at": string,"customer_id": string | null,"id": string,"owner_id": string,"phone_hash": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id"?: string | null,"id"?: string,"owner_id": string,"phone_hash"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: string | null,"id"?: string,"owner_id"?: string,"phone_hash"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocked_customers_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"booking_events": {
                  Row: {
                    "actor": string,"booking_id": string,"created_at": string,"data": NonNullable<Json>,"event": string,"from_status": string | null,"id": number,"owner_id": string,"to_status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor": string,"booking_id": string,"created_at"?: string,"data"?: NonNullable<Json>,"event": string,"from_status"?: string | null,"id"?: never,"owner_id": string,"to_status"?: string | null
                  }
                  Update: {
                    "actor"?: string,"booking_id"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"event"?: string,"from_status"?: string | null,"id"?: never,"owner_id"?: string,"to_status"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "booking_events_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_events_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"bookings": {
                  Row: {
                    "anonymized_at": string | null,"approval_expires_at": string | null,"cancel_reason": string | null,"client_claimed_paid_at": string | null,"client_id": string,"client_name": string,"client_phone": string,"client_request_id": string | null,"completed_at": string | null,"confirmed_at": string | null,"created_at": string,"customer_id": string | null,"deleted_at": string | null,"deposit_code": string,"deposit_vnd": number,"ends_at": string,"hold_expires_at": string | null,"hold_extended": boolean,"id": string,"location": string | null,"note": string | null,"owner_id": string,"package_id": string | null,"package_name": string,"privacy_ack_at": string | null,"privacy_version": string | null,"public_token": string,"shoot_marked_by_customer_at": string | null,"source": string,"source_detail": string | null,"starts_at": string,"status": string,"total_vnd": number,"trust_level_at_booking": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "anonymized_at"?: string | null,"approval_expires_at"?: string | null,"cancel_reason"?: string | null,"client_claimed_paid_at"?: string | null,"client_id": string,"client_name": string,"client_phone": string,"client_request_id"?: string | null,"completed_at"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"customer_id"?: string | null,"deleted_at"?: string | null,"deposit_code"?: string,"deposit_vnd": number,"ends_at": string,"hold_expires_at"?: string | null,"hold_extended"?: boolean,"id"?: string,"location"?: string | null,"note"?: string | null,"owner_id": string,"package_id"?: string | null,"package_name": string,"privacy_ack_at"?: string | null,"privacy_version"?: string | null,"public_token"?: string,"shoot_marked_by_customer_at"?: string | null,"source": string,"source_detail"?: string | null,"starts_at": string,"status": string,"total_vnd": number,"trust_level_at_booking"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "anonymized_at"?: string | null,"approval_expires_at"?: string | null,"cancel_reason"?: string | null,"client_claimed_paid_at"?: string | null,"client_id"?: string,"client_name"?: string,"client_phone"?: string,"client_request_id"?: string | null,"completed_at"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"customer_id"?: string | null,"deleted_at"?: string | null,"deposit_code"?: string,"deposit_vnd"?: number,"ends_at"?: string,"hold_expires_at"?: string | null,"hold_extended"?: boolean,"id"?: string,"location"?: string | null,"note"?: string | null,"owner_id"?: string,"package_id"?: string | null,"package_name"?: string,"privacy_ack_at"?: string | null,"privacy_version"?: string | null,"public_token"?: string,"shoot_marked_by_customer_at"?: string | null,"source"?: string,"source_detail"?: string | null,"starts_at"?: string,"status"?: string,"total_vnd"?: number,"trust_level_at_booking"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"email": string | null,"id": string,"name": string,"note": string | null,"owner_id": string,"phone": string,"updated_at": string,"zalo": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"email"?: string | null,"id"?: string,"name": string,"note"?: string | null,"owner_id"?: string,"phone": string,"updated_at"?: string,"zalo"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"email"?: string | null,"id"?: string,"name"?: string,"note"?: string | null,"owner_id"?: string,"phone"?: string,"updated_at"?: string,"zalo"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clients_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_profiles": {
                  Row: {
                    "accepted_terms_at": string,"created_at": string,"deleted_at": string | null,"device_hash": string | null,"display_name": string,"id": string,"notify_review_prompts": boolean,"notify_shoot_reminders": boolean,"phone": string | null,"status": string,"status_reason": string | null,"terms_version": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_terms_at": string,"created_at"?: string,"deleted_at"?: string | null,"device_hash"?: string | null,"display_name": string,"id": string,"notify_review_prompts"?: boolean,"notify_shoot_reminders"?: boolean,"phone"?: string | null,"status"?: string,"status_reason"?: string | null,"terms_version": string,"updated_at"?: string
                  }
                  Update: {
                    "accepted_terms_at"?: string,"created_at"?: string,"deleted_at"?: string | null,"device_hash"?: string | null,"display_name"?: string,"id"?: string,"notify_review_prompts"?: boolean,"notify_shoot_reminders"?: boolean,"phone"?: string | null,"status"?: string,"status_reason"?: string | null,"terms_version"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"device_tokens": {
                  Row: {
                    "created_at": string,"expo_token": string,"id": string,"last_seen_at": string,"platform": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expo_token": string,"id"?: string,"last_seen_at"?: string,"platform": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"expo_token"?: string,"id"?: string,"last_seen_at"?: string,"platform"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"feature_flags": {
                  Row: {
                    "enabled": boolean,"key": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "enabled"?: boolean,"key": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "enabled"?: boolean,"key"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"moderation_actions": {
                  Row: {
                    "active": boolean,"auto": boolean,"created_at": string,"created_by": string | null,"customer_id": string | null,"expires_at": string | null,"id": number,"kind": string,"level": number,"owner_id": string | null,"reason_code": string,"report_id": string | null,"revoked_at": string | null,"revoked_by": string | null,"subject_id": string | null,"subject_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"auto"?: boolean,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"expires_at"?: string | null,"id"?: never,"kind": string,"level": number,"owner_id"?: string | null,"reason_code": string,"report_id"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"subject_id"?: string | null,"subject_type": string
                  }
                  Update: {
                    "active"?: boolean,"auto"?: boolean,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"expires_at"?: string | null,"id"?: never,"kind"?: string,"level"?: number,"owner_id"?: string | null,"reason_code"?: string,"report_id"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"subject_id"?: string | null,"subject_type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"moderation_appeals": {
                  Row: {
                    "action_id": number | null,"appellant_id": string,"appellant_role": string,"body": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_reason_code": string | null,"evidence_path": string | null,"id": number,"media_id": string | null,"status": string,"subject_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action_id"?: number | null,"appellant_id": string,"appellant_role": string,"body": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_reason_code"?: string | null,"evidence_path"?: string | null,"id"?: never,"media_id"?: string | null,"status"?: string,"subject_type": string
                  }
                  Update: {
                    "action_id"?: number | null,"appellant_id"?: string,"appellant_role"?: string,"body"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_reason_code"?: string | null,"evidence_path"?: string | null,"id"?: never,"media_id"?: string | null,"status"?: string,"subject_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "moderation_appeals_action_id_fkey"
      columns: ["action_id"]
isOneToOne: false
      referencedRelation: "moderation_actions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_appeals_media_id_fkey"
      columns: ["media_id"]
isOneToOne: false
      referencedRelation: "portfolio_media"
      referencedColumns: ["id"]
    }
                  ]
                },"moderation_decisions": {
                  Row: {
                    "created_at": string,"decided_by": string,"decision": string,"id": number,"item_id": number | null,"note": string | null,"reason_code": string | null,"subject_id": string | null,"subject_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_by": string,"decision": string,"id"?: never,"item_id"?: number | null,"note"?: string | null,"reason_code"?: string | null,"subject_id"?: string | null,"subject_type": string
                  }
                  Update: {
                    "created_at"?: string,"decided_by"?: string,"decision"?: string,"id"?: never,"item_id"?: number | null,"note"?: string | null,"reason_code"?: string | null,"subject_id"?: string | null,"subject_type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"moderation_items": {
                  Row: {
                    "claimed_at": string | null,"claimed_by": string | null,"created_at": string,"decided_at": string | null,"flags": (string)[],"id": number,"owner_id": string | null,"priority": number,"status": string,"subject_id": string | null,"subject_num": number | null,"subject_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "claimed_at"?: string | null,"claimed_by"?: string | null,"created_at"?: string,"decided_at"?: string | null,"flags"?: (string)[],"id"?: never,"owner_id"?: string | null,"priority"?: number,"status"?: string,"subject_id"?: string | null,"subject_num"?: number | null,"subject_type": string
                  }
                  Update: {
                    "claimed_at"?: string | null,"claimed_by"?: string | null,"created_at"?: string,"decided_at"?: string | null,"flags"?: (string)[],"id"?: never,"owner_id"?: string | null,"priority"?: number,"status"?: string,"subject_id"?: string | null,"subject_num"?: number | null,"subject_type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notifications_outbox": {
                  Row: {
                    "attempts": number,"audience": string,"created_at": string,"dedupe_key": string | null,"id": number,"kind": string,"last_error": string | null,"next_attempt_at": string,"payload": NonNullable<Json>,"sent_at": string | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"audience"?: string,"created_at"?: string,"dedupe_key"?: string | null,"id"?: never,"kind": string,"last_error"?: string | null,"next_attempt_at"?: string,"payload": NonNullable<Json>,"sent_at"?: string | null,"status"?: string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"audience"?: string,"created_at"?: string,"dedupe_key"?: string | null,"id"?: never,"kind"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"payload"?: NonNullable<Json>,"sent_at"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"operators": {
                  Row: {
                    "created_at": string,"revoked_at": string | null,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"revoked_at"?: string | null,"role": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"revoked_at"?: string | null,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"packages": {
                  Row: {
                    "active": boolean,"category_id": number | null,"created_at": string,"delivery_days": number | null,"deposit_percent": number,"description": string | null,"duration_min": number,"extras": (string)[],"id": string,"inclusions_complete": boolean | null,"location_count": number | null,"name": string,"owner_id": string,"photo_count": number | null,"price_vnd": number,"requires_approval": boolean,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"category_id"?: number | null,"created_at"?: string,"delivery_days"?: number | null,"deposit_percent"?: number,"description"?: string | null,"duration_min": number,"extras"?: (string)[],"id"?: string,"inclusions_complete"?: never,"location_count"?: number | null,"name": string,"owner_id"?: string,"photo_count"?: number | null,"price_vnd": number,"requires_approval"?: boolean,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"category_id"?: number | null,"created_at"?: string,"delivery_days"?: number | null,"deposit_percent"?: number,"description"?: string | null,"duration_min"?: number,"extras"?: (string)[],"id"?: string,"inclusions_complete"?: never,"location_count"?: number | null,"name"?: string,"owner_id"?: string,"photo_count"?: number | null,"price_vnd"?: number,"requires_approval"?: boolean,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "packages_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "shoot_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_vnd": number,"booking_id": string,"confirmed_at": string,"id": string,"kind": string,"note": string | null,"owner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_vnd": number,"booking_id": string,"confirmed_at"?: string,"id"?: string,"kind": string,"note"?: string | null,"owner_id": string
                  }
                  Update: {
                    "amount_vnd"?: number,"booking_id"?: string,"confirmed_at"?: string,"id"?: string,"kind"?: string,"note"?: string | null,"owner_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"photographer_categories": {
                  Row: {
                    "category_id": number,"owner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": number,"owner_id": string
                  }
                  Update: {
                    "category_id"?: number,"owner_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "photographer_categories_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "shoot_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "photographer_categories_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"photographer_public": {
                  Row: {
                    "approved_sample_count": number,"avatar_media_id": string | null,"blocked_reasons": (string)[],"cover_media_id": string | null,"discovery_enabled": boolean,"is_listed": boolean,"listed_at": string | null,"max_price_vnd": number | null,"min_duration_min": number | null,"min_price_vnd": number | null,"next_free_at": string | null,"next_free_date": string | null,"owner_id": string,"rating_count": number,"rating_sum": number,"search_text": string,"style_slugs": (string)[],"tagline": string | null,"updated_at": string,"verified_at": string | null,"years_experience": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_sample_count"?: number,"avatar_media_id"?: string | null,"blocked_reasons"?: (string)[],"cover_media_id"?: string | null,"discovery_enabled"?: boolean,"is_listed"?: boolean,"listed_at"?: string | null,"max_price_vnd"?: number | null,"min_duration_min"?: number | null,"min_price_vnd"?: number | null,"next_free_at"?: string | null,"next_free_date"?: string | null,"owner_id": string,"rating_count"?: number,"rating_sum"?: number,"search_text"?: string,"style_slugs"?: (string)[],"tagline"?: string | null,"updated_at"?: string,"verified_at"?: string | null,"years_experience"?: number | null
                  }
                  Update: {
                    "approved_sample_count"?: number,"avatar_media_id"?: string | null,"blocked_reasons"?: (string)[],"cover_media_id"?: string | null,"discovery_enabled"?: boolean,"is_listed"?: boolean,"listed_at"?: string | null,"max_price_vnd"?: number | null,"min_duration_min"?: number | null,"min_price_vnd"?: number | null,"next_free_at"?: string | null,"next_free_date"?: string | null,"owner_id"?: string,"rating_count"?: number,"rating_sum"?: number,"search_text"?: string,"style_slugs"?: (string)[],"tagline"?: string | null,"updated_at"?: string,"verified_at"?: string | null,"years_experience"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "photographer_public_avatar_fk"
      columns: ["avatar_media_id"]
isOneToOne: false
      referencedRelation: "portfolio_media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "photographer_public_cover_fk"
      columns: ["cover_media_id"]
isOneToOne: false
      referencedRelation: "portfolio_media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "photographer_public_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"photographer_regions": {
                  Row: {
                    "is_primary": boolean,"owner_id": string,"region_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "is_primary"?: boolean,"owner_id": string,"region_id": number
                  }
                  Update: {
                    "is_primary"?: boolean,"owner_id"?: string,"region_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "photographer_regions_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "photographer_regions_region_id_fkey"
      columns: ["region_id"]
isOneToOne: false
      referencedRelation: "regions"
      referencedColumns: ["id"]
    }
                  ]
                },"photographer_verifications": {
                  Row: {
                    "bank_check": Json | null,"bank_fingerprint": string | null,"code_expires_at": string | null,"created_at": string,"declared_name": string | null,"doc_front_path": string | null,"files_purge_after": string | null,"files_purged_at": string | null,"id": string,"method": string,"name_matches_bank": boolean | null,"owner_id": string,"recheck_deadline": string | null,"reject_code": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"selfie_path": string | null,"status": string,"submitted_at": string | null,"transfer_claimed_at": string | null,"verification_code": string | null,"verified_name_norm": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bank_check"?: Json | null,"bank_fingerprint"?: string | null,"code_expires_at"?: string | null,"created_at"?: string,"declared_name"?: string | null,"doc_front_path"?: string | null,"files_purge_after"?: string | null,"files_purged_at"?: string | null,"id"?: string,"method"?: string,"name_matches_bank"?: boolean | null,"owner_id": string,"recheck_deadline"?: string | null,"reject_code"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"selfie_path"?: string | null,"status"?: string,"submitted_at"?: string | null,"transfer_claimed_at"?: string | null,"verification_code"?: string | null,"verified_name_norm"?: string | null
                  }
                  Update: {
                    "bank_check"?: Json | null,"bank_fingerprint"?: string | null,"code_expires_at"?: string | null,"created_at"?: string,"declared_name"?: string | null,"doc_front_path"?: string | null,"files_purge_after"?: string | null,"files_purged_at"?: string | null,"id"?: string,"method"?: string,"name_matches_bank"?: boolean | null,"owner_id"?: string,"recheck_deadline"?: string | null,"reject_code"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"selfie_path"?: string | null,"status"?: string,"submitted_at"?: string | null,"transfer_claimed_at"?: string | null,"verification_code"?: string | null,"verified_name_norm"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "photographer_verifications_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"portfolio_media": {
                  Row: {
                    "alt_text": string | null,"blurhash": string | null,"bytes": number | null,"caption": string | null,"category_id": number | null,"content_sha256": string | null,"created_at": string,"files_purged_at": string | null,"has_people": boolean,"height": number | null,"hidden_by_operator": boolean,"hidden_by_owner": boolean,"id": string,"kind": string,"mime": string | null,"next_attempt_at": string,"original_path": string | null,"owner_id": string,"phash": number | null,"process_attempts": number,"reject_code": string | null,"removed_at": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"sort_order": number,"status": string,"subjects_consent": boolean,"subjects_consent_at": string | null,"subjects_consent_version": string | null,"width": number | null,"internal_public_media_json": Json | null
                  }
                  ComputedFields: "internal_public_media_json"
                  Insert: {
                    "alt_text"?: string | null,"blurhash"?: string | null,"bytes"?: number | null,"caption"?: string | null,"category_id"?: number | null,"content_sha256"?: string | null,"created_at"?: string,"files_purged_at"?: string | null,"has_people"?: boolean,"height"?: number | null,"hidden_by_operator"?: boolean,"hidden_by_owner"?: boolean,"id"?: string,"kind": string,"mime"?: string | null,"next_attempt_at"?: string,"original_path"?: string | null,"owner_id": string,"phash"?: number | null,"process_attempts"?: number,"reject_code"?: string | null,"removed_at"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"sort_order"?: number,"status"?: string,"subjects_consent"?: boolean,"subjects_consent_at"?: string | null,"subjects_consent_version"?: string | null,"width"?: number | null
                  }
                  Update: {
                    "alt_text"?: string | null,"blurhash"?: string | null,"bytes"?: number | null,"caption"?: string | null,"category_id"?: number | null,"content_sha256"?: string | null,"created_at"?: string,"files_purged_at"?: string | null,"has_people"?: boolean,"height"?: number | null,"hidden_by_operator"?: boolean,"hidden_by_owner"?: boolean,"id"?: string,"kind"?: string,"mime"?: string | null,"next_attempt_at"?: string,"original_path"?: string | null,"owner_id"?: string,"phash"?: number | null,"process_attempts"?: number,"reject_code"?: string | null,"removed_at"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"sort_order"?: number,"status"?: string,"subjects_consent"?: boolean,"subjects_consent_at"?: string | null,"subjects_consent_version"?: string | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "portfolio_media_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "shoot_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "portfolio_media_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "accepted_terms_at": string,"allow_trusted_direct": boolean,"avatar_url": string | null,"bank_account_name": string | null,"bank_account_no": string | null,"bank_bin": string | null,"bank_updated_at": string | null,"bio": string | null,"buffer_min": number,"cancel_policy": string | null,"created_at": string,"deleted_at": string | null,"display_name": string,"hold_hours": number,"id": string,"max_pending_holds": number,"min_notice_hours": number,"notify_new_reviews": boolean,"notify_tomorrow": boolean,"phone": string | null,"plan": string,"plan_until": string | null,"slug": string,"slug_changed_at": string | null,"status": string,"status_reason": string | null,"terms_version": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_terms_at": string,"allow_trusted_direct"?: boolean,"avatar_url"?: string | null,"bank_account_name"?: string | null,"bank_account_no"?: string | null,"bank_bin"?: string | null,"bank_updated_at"?: string | null,"bio"?: string | null,"buffer_min"?: number,"cancel_policy"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"display_name": string,"hold_hours"?: number,"id": string,"max_pending_holds"?: number,"min_notice_hours"?: number,"notify_new_reviews"?: boolean,"notify_tomorrow"?: boolean,"phone"?: string | null,"plan"?: string,"plan_until"?: string | null,"slug": string,"slug_changed_at"?: string | null,"status"?: string,"status_reason"?: string | null,"terms_version": string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "accepted_terms_at"?: string,"allow_trusted_direct"?: boolean,"avatar_url"?: string | null,"bank_account_name"?: string | null,"bank_account_no"?: string | null,"bank_bin"?: string | null,"bank_updated_at"?: string | null,"bio"?: string | null,"buffer_min"?: number,"cancel_policy"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"display_name"?: string,"hold_hours"?: number,"id"?: string,"max_pending_holds"?: number,"min_notice_hours"?: number,"notify_new_reviews"?: boolean,"notify_tomorrow"?: boolean,"phone"?: string | null,"plan"?: string,"plan_until"?: string | null,"slug"?: string,"slug_changed_at"?: string | null,"status"?: string,"status_reason"?: string | null,"terms_version"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rate_limits": {
                  Row: {
                    "count": number,"key": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count": number,"key": string,"window_start": string
                  }
                  Update: {
                    "count"?: number,"key"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"regions": {
                  Row: {
                    "active": boolean,"admin_unit_version": string,"code": string,"id": number,"name": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"admin_unit_version": string,"code": string,"id": number,"name": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "active"?: boolean,"admin_unit_version"?: string,"code"?: string,"id"?: number,"name"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"reserved_slugs": {
                  Row: {
                    "active": boolean,"created_at": string,"kind": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"kind"?: string,"slug": string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"kind"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"review_edits": {
                  Row: {
                    "body": string | null,"edited_at": string,"id": number,"rating": number | null,"review_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"edited_at"?: string,"id"?: never,"rating"?: number | null,"review_id": string
                  }
                  Update: {
                    "body"?: string | null,"edited_at"?: string,"id"?: never,"rating"?: number | null,"review_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "review_edits_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "author_display": string,"body": string | null,"booking_id": string,"counts_in_score": boolean,"created_at": string,"customer_id": string | null,"edit_deadline": string,"edited_at": string | null,"hidden_reason_code": string | null,"hold_reason_codes": (string)[],"id": string,"owner_id": string,"owner_replied_at": string | null,"owner_reply": string | null,"rating": number,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_display": string,"body"?: string | null,"booking_id": string,"counts_in_score"?: boolean,"created_at"?: string,"customer_id"?: string | null,"edit_deadline": string,"edited_at"?: string | null,"hidden_reason_code"?: string | null,"hold_reason_codes"?: (string)[],"id"?: string,"owner_id": string,"owner_replied_at"?: string | null,"owner_reply"?: string | null,"rating": number,"status"?: string
                  }
                  Update: {
                    "author_display"?: string,"body"?: string | null,"booking_id"?: string,"counts_in_score"?: boolean,"created_at"?: string,"customer_id"?: string | null,"edit_deadline"?: string,"edited_at"?: string | null,"hidden_reason_code"?: string | null,"hold_reason_codes"?: (string)[],"id"?: string,"owner_id"?: string,"owner_replied_at"?: string | null,"owner_reply"?: string | null,"rating"?: number,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: true
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_photographers": {
                  Row: {
                    "created_at": string,"customer_id": string,"owner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id": string,"owner_id": string
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: string,"owner_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_photographers_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customer_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_photographers_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"shoot_categories": {
                  Row: {
                    "active": boolean,"icon_key": string | null,"id": number,"name": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"icon_key"?: string | null,"id": number,"name": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "active"?: boolean,"icon_key"?: string | null,"id"?: number,"name"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"slug_history": {
                  Row: {
                    "old_slug": string,"owner_id": string,"released_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "old_slug": string,"owner_id": string,"released_at"?: string
                  }
                  Update: {
                    "old_slug"?: string,"owner_id"?: string,"released_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "slug_history_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"style_tags": {
                  Row: {
                    "active": boolean,"id": number,"name": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"id": number,"name": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "active"?: boolean,"id"?: number,"name"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"subscriptions": {
                  Row: {
                    "amount_vnd": number,"created_at": string,"id": string,"owner_id": string | null,"paid_at": string,"period_end": string,"period_start": string,"plan": string,"reference": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_vnd": number,"created_at"?: string,"id"?: string,"owner_id"?: string | null,"paid_at": string,"period_end": string,"period_start": string,"plan": string,"reference"?: string | null
                  }
                  Update: {
                    "amount_vnd"?: number,"created_at"?: string,"id"?: string,"owner_id"?: string | null,"paid_at"?: string,"period_end"?: string,"period_start"?: string,"plan"?: string,"reference"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"time_off": {
                  Row: {
                    "ends_at": string,"id": string,"owner_id": string,"reason": string | null,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ends_at": string,"id"?: string,"owner_id"?: string,"reason"?: string | null,"starts_at": string
                  }
                  Update: {
                    "ends_at"?: string,"id"?: string,"owner_id"?: string,"reason"?: string | null,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_off_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_add_operator":
{ Args: { "p_actor": string,"p_reason": string,"p_role": string,"p_user_id": string }; Returns: Json
                           },
"admin_apply_moderation_action":
{ Args: { "p_actor": string,"p_expires_at": string,"p_kind": string,"p_level": number,"p_reason": string,"p_reason_code": string,"p_report_id": string,"p_subject_id": string,"p_subject_type": string }; Returns: Json
                           },
"admin_claim_moderation_item":
{ Args: { "p_actor": string,"p_item_id": number }; Returns: Json
                           },
"admin_close_report":
{ Args: { "p_actor": string,"p_reason": string,"p_report_id": string,"p_status": string }; Returns: Json
                           },
"admin_decide_appeal":
{ Args: { "p_actor": string,"p_appeal_id": number,"p_decision": string,"p_force_same_actor"?: boolean,"p_reason": string,"p_reason_code": string }; Returns: Json
                           },
"admin_decide_media":
{ Args: { "p_actor": string,"p_decision": string,"p_media_id": string,"p_note": string,"p_reason"?: string,"p_reason_code": string }; Returns: Json
                           },
"admin_decide_media_batch":
{ Args: { "p_actor": string,"p_decision": string,"p_items": Json,"p_reason"?: string }; Returns: Json
                           },
"admin_decide_verification":
{ Args: { "p_actor": string,"p_bank_check": Json,"p_decision": string,"p_name_matches_bank": boolean,"p_reason": string,"p_reject_code": string,"p_verification_id": string,"p_verified_name": string }; Returns: Json
                           },
"admin_delete_customer":
{ Args: { "p_actor": string,"p_customer": string,"p_reason": string }; Returns: Json
                           },
"admin_export_booking_evidence":
{ Args: { "p_actor": string,"p_booking_id": string,"p_reason": string,"p_requester_kind": string }; Returns: Json
                           },
"admin_export_customer_data":
{ Args: { "p_actor": string,"p_customer": string,"p_reason": string }; Returns: Json
                           },
"admin_export_owner_data":
{ Args: { "p_actor": string,"p_owner": string,"p_reason": string }; Returns: Json
                           },
"admin_get_appeal_subject":
{ Args: { "p_actor": string,"p_appeal_id": number }; Returns: Json
                           },
"admin_get_media_review":
{ Args: { "p_actor": string,"p_media_id": string }; Returns: Json
                           },
"admin_get_operator_role":
{ Args: { "p_user_id": string }; Returns: string
                           },
"admin_hide_review":
{ Args: { "p_actor": string,"p_reason": string,"p_reason_code": string,"p_review_id": string }; Returns: Json
                           },
"admin_issue_media_preview":
{ Args: { "p_actor": string,"p_media_id": string }; Returns: Json
                           },
"admin_issue_verification_url":
{ Args: { "p_actor": string,"p_verification_id": string }; Returns: Json
                           },
"admin_list_appeals":
{ Args: { "p_actor"?: string,"p_cursor"?: number,"p_limit"?: number,"p_status"?: string }; Returns: Json
                           },
"admin_list_audit":
{ Args: { "p_actor"?: string,"p_cursor"?: number,"p_filters"?: Json,"p_limit"?: number }; Returns: Json
                           },
"admin_list_catalog":
{ Args: { "p_actor"?: string,"p_include_inactive"?: boolean,"p_kind": string }; Returns: Json
                           },
"admin_list_moderation_queue":
{ Args: { "p_actor"?: string,"p_cursor"?: number,"p_limit"?: number,"p_only_unflagged"?: boolean,"p_status"?: string,"p_type"?: string }; Returns: Json
                           },
"admin_list_reports":
{ Args: { "p_actor": string,"p_cursor": number,"p_limit": number,"p_severity": string,"p_status": string,"p_target_type": string }; Returns: Json
                           },
"admin_list_verifications":
{ Args: { "p_actor": string,"p_cursor": number,"p_limit": number,"p_method": string,"p_status": string }; Returns: Json
                           },
"admin_region_stats":
{ Args: { "p_actor"?: string }; Returns: Json
                           },
"admin_require_reason":
{ Args: { "p_reason": string }; Returns: undefined
                           },
"admin_resolve_report":
{ Args: { "p_action": string,"p_actor": string,"p_reason": string,"p_report_id": string,"p_resolution": string }; Returns: Json
                           },
"admin_restore_review":
{ Args: { "p_actor": string,"p_reason": string,"p_reason_code": string,"p_review_id": string }; Returns: Json
                           },
"admin_revoke_moderation_action":
{ Args: { "p_action_id": number,"p_actor": string,"p_reason": string }; Returns: Json
                           },
"admin_revoke_operator":
{ Args: { "p_actor": string,"p_reason": string,"p_user_id": string }; Returns: Json
                           },
"admin_revoke_verification":
{ Args: { "p_actor": string,"p_owner": string,"p_reason": string }; Returns: Json
                           },
"admin_set_feature_flag":
{ Args: { "p_actor": string,"p_enabled": boolean,"p_key": string,"p_reason": string }; Returns: Json
                           },
"admin_set_plan":
{ Args: { "p_actor": string,"p_amount_vnd": number,"p_owner": string,"p_reason": string,"p_reference": string,"p_until": string }; Returns: Json
                           },
"admin_set_review_counts":
{ Args: { "p_actor": string,"p_counts": boolean,"p_reason": string,"p_review_id": string }; Returns: Json
                           },
"admin_suspend_customer":
{ Args: { "p_actor": string,"p_customer": string,"p_reason": string }; Returns: Json
                           },
"admin_suspend_profile":
{ Args: { "p_actor": string,"p_owner": string,"p_reason": string }; Returns: Json
                           },
"admin_unsuspend_customer":
{ Args: { "p_actor": string,"p_customer": string,"p_reason": string }; Returns: Json
                           },
"admin_unsuspend_profile":
{ Args: { "p_actor": string,"p_owner": string,"p_reason": string }; Returns: Json
                           },
"admin_upsert_category":
{ Args: { "p_active": boolean,"p_actor": string,"p_icon_key": string,"p_id": number,"p_name": string,"p_reason": string,"p_slug": string,"p_sort_order": number }; Returns: Json
                           },
"admin_upsert_region":
{ Args: { "p_active": boolean,"p_actor": string,"p_admin_unit_version": string,"p_code": string,"p_id": number,"p_name": string,"p_reason": string,"p_slug": string,"p_sort_order": number }; Returns: Json
                           },
"admin_upsert_reserved_slug":
{ Args: { "p_active": boolean,"p_actor": string,"p_kind": string,"p_reason": string,"p_slug": string }; Returns: Json
                           },
"admin_upsert_style_tag":
{ Args: { "p_active": boolean,"p_actor": string,"p_id": number,"p_name": string,"p_reason": string,"p_slug": string,"p_sort_order": number }; Returns: Json
                           },
"compute_deposit_vnd":
{ Args: { "p_pct": number,"p_total": number }; Returns: number
                           },
"customer_appeal_action":
{ Args: { "p_action_id": number,"p_body": string }; Returns: Json
                           },
"customer_claim_paid":
{ Args: { "p_booking_id": string }; Returns: Json
                           },
"customer_create_booking":
{ Args: { "p_client_request_id"?: string,"p_contact": Json,"p_entry"?: string,"p_location": string,"p_note": string,"p_package_id": string,"p_privacy_version": string,"p_slug": string,"p_starts_at": string }; Returns: Json
                           },
"customer_discover_home":
{ Args: { "p_region_id"?: number }; Returns: Json
                           },
"customer_ensure_profile":
{ Args: { "p_device_hash"?: string,"p_display_name": string,"p_phone": string,"p_terms_version": string }; Returns: Json
                           },
"customer_export_my_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"customer_get_booking":
{ Args: { "p_booking_id": string }; Returns: Json
                           },
"customer_get_booking_payment":
{ Args: { "p_booking_id": string }; Returns: Json
                           },
"customer_get_busy_batch":
{ Args: { "p_from": string,"p_slugs": (string)[],"p_to": string }; Returns: Json
                           },
"customer_get_deletion_preview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"customer_get_me":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"customer_get_photographer_page":
{ Args: { "p_slug": string }; Returns: Json
                           },
"customer_get_review_context":
{ Args: { "p_booking_id": string }; Returns: Json
                           },
"customer_get_reviews":
{ Args: { "p_cursor"?: number,"p_limit"?: number,"p_slug": string }; Returns: Json
                           },
"customer_get_saved_ids":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"customer_get_slots_data":
{ Args: { "p_from": string,"p_slug": string,"p_to": string }; Returns: Json
                           },
"customer_list_bookings":
{ Args: { "p_cursor"?: Json,"p_limit"?: number,"p_scope": string }; Returns: Json
                           },
"customer_list_moderation_notices":
{ Args: { "p_cursor"?: string,"p_limit"?: number }; Returns: Json
                           },
"customer_list_saved":
{ Args: { "p_cursor"?: Json,"p_limit"?: number }; Returns: Json
                           },
"customer_mark_shoot_happened":
{ Args: { "p_booking_id": string }; Returns: Json
                           },
"customer_register_device":
{ Args: { "p_platform": string,"p_token": string }; Returns: Json
                           },
"customer_report":
{ Args: { "p_detail"?: string,"p_reason"?: string,"p_slug"?: string,"p_target_id"?: string,"p_target_type": string }; Returns: Json
                           },
"customer_request_account_deletion":
{ Args: { "p_keep_reviews"?: boolean }; Returns: Json
                           },
"customer_save_photographer":
{ Args: { "p_slug": string }; Returns: Json
                           },
"customer_search_photographers":
{ Args: { "p_budget_max"?: number,"p_budget_min"?: number,"p_category_ids"?: (number)[],"p_cursor"?: Json,"p_date"?: string,"p_limit"?: number,"p_query"?: string,"p_region_id"?: number,"p_sort"?: string,"p_with_count"?: boolean }; Returns: Json
                           },
"customer_submit_review":
{ Args: { "p_author_display"?: string,"p_body"?: string,"p_booking_id": string,"p_rating": number }; Returns: Json
                           },
"customer_trust_level":
{ Args: { "p_customer_id": string,"p_owner_id"?: string }; Returns: Json
                           },
"customer_unregister_device":
{ Args: { "p_token": string }; Returns: Json
                           },
"customer_unsave_photographer":
{ Args: { "p_slug": string }; Returns: Json
                           },
"customer_update_review":
{ Args: { "p_author_display"?: string,"p_body"?: string,"p_rating": number,"p_review_id": string }; Returns: Json
                           },
"discovery_blockers":
{ Args: { "p_owner": string }; Returns: (string)[]
                           },
"gen_deposit_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"gen_public_token":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"internal_anonymize_customer_data":
{ Args: { "p_ids": (string)[] }; Returns: number
                           },
"internal_appeal_action":
{ Args: { "p_action_id": number,"p_body": string,"p_role": string,"p_uid": string }; Returns: Json
                           },
"internal_apply_moderation_action":
{ Args: { "p_auto": boolean,"p_created_by": string,"p_expires_at": string,"p_kind": string,"p_level": number,"p_reason": string,"p_reason_code": string,"p_report_id": string,"p_subject_id": string,"p_subject_type": string }; Returns: Json
                           },
"internal_apply_report_severity":
{ Args: { "p_report_id": string }; Returns: undefined
                           },
"internal_approve_media":
{ Args: { "p_actor": string,"p_from": string,"p_media_id": string,"p_reason": string,"p_reason_code": string }; Returns: Json
                           },
"internal_author_display":
{ Args: { "p_name": string }; Returns: string
                           },
"internal_bank_fingerprint":
{ Args: { "p_account_no": string,"p_bin": string }; Returns: string
                           },
"internal_claim_paid":
{ Args: { "p_booking_id": string,"p_via"?: string }; Returns: Json
                           },
"internal_compute_search_text":
{ Args: { "p_owner": string,"p_styles": (string)[],"p_tagline": string }; Returns: string
                           },
"internal_create_booking":
{ Args: { "p_client": Json,"p_client_request_id"?: string,"p_customer_id": string,"p_entry"?: string,"p_location": string,"p_note": string,"p_package_id": string,"p_privacy_version": string,"p_slug": string,"p_source": string,"p_starts_at": string }; Returns: Json
                           },
"internal_delete_customer":
{ Args: { "p_actor": string,"p_actor_id": string,"p_keep_reviews": boolean,"p_reason": string,"p_uid": string }; Returns: undefined
                           },
"internal_discover_candidates":
{ Args: { "p_bmax": number,"p_bmin": number,"p_cats": (number)[],"p_date": string,"p_like": string,"p_region": number,"p_seed": string,"p_sort": string }; Returns: {
              "h": string,"k1": number,"kd": string,"owner_id": string,"price": number
            }[]
                           },
"internal_discovery_item":
{ Args: { "p_owner": string }; Returns: Json
                           },
"internal_edge_post":
{ Args: { "p_secret_name": string,"p_url_name": string }; Returns: boolean
                           },
"internal_effective_status":
{ Args: { "p_hold": string,"p_source": string,"p_status": string }; Returns: string
                           } |
{ Args: { "p_approval": string,"p_hold": string,"p_source": string,"p_status": string }; Returns: string
                           },
"internal_enqueue_customer_notification":
{ Args: { "p_dedupe": string,"p_kind": string,"p_payload": Json,"p_user": string }; Returns: undefined
                           },
"internal_feature_enabled":
{ Args: { "p_key": string }; Returns: boolean
                           },
"internal_item_locked_by_other":
{ Args: { "p_actor": string,"p_subject_id": string,"p_subject_num": number,"p_subject_type": string }; Returns: boolean
                           },
"internal_norm_name":
{ Args: { "p_name": string }; Returns: string
                           },
"internal_notification_opted_out":
{ Args: { "p_kind": string,"p_user": string }; Returns: boolean
                           },
"internal_phone_hash":
{ Args: { "p_phone": string }; Returns: string
                           },
"internal_photographer_verified":
{ Args: { "p_owner": string }; Returns: boolean
                           },
"internal_public_media_json":
{ Args: { "m": Omit<Database["public"]['Tables']["portfolio_media"]['Row'], Database["public"]['Tables']["portfolio_media"]['ComputedFields']> }; Returns: Json
                           },
"internal_recompute_rating":
{ Args: { "p_owner": string }; Returns: undefined
                           },
"internal_register_device":
{ Args: { "p_platform": string,"p_token": string,"p_user": string }; Returns: Json
                           },
"internal_report_severity":
{ Args: { "p_reason": string,"p_target_type": string }; Returns: string
                           },
"internal_require_admin":
{ Args: { "p_actor": string }; Returns: undefined
                           },
"internal_require_customer":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"internal_require_customer_any":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"internal_require_operator":
{ Args: { "p_actor": string }; Returns: undefined
                           },
"internal_review_contact_info":
{ Args: { "p_text": string }; Returns: boolean
                           },
"internal_review_error":
{ Args: { "p_reason": string }; Returns: Json
                           },
"internal_review_risk":
{ Args: { "p_body": string,"p_customer": string,"p_owner": string }; Returns: (string)[]
                           },
"internal_revoke_moderation_action":
{ Args: { "p_action_id": number,"p_actor": string,"p_reason": string }; Returns: Json
                           },
"internal_text_rejected":
{ Args: { "p_text": string }; Returns: boolean
                           },
"internal_trust_param":
{ Args: { "p_name": string }; Returns: number
                           },
"internal_verification_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"internal_verification_submits_7d":
{ Args: { "p_owner": string }; Returns: number
                           },
"is_occupying":
{ Args: { "p_status": string }; Returns: boolean
                           },
"is_public_source":
{ Args: { "p_source": string }; Returns: boolean
                           },
"mark_availability_dirty":
{ Args: { "p_owner": string }; Returns: undefined
                           },
"owner_appeal_action":
{ Args: { "p_action_id": number,"p_body": string }; Returns: Json
                           },
"owner_appeal_media":
{ Args: { "p_body": string,"p_evidence_path"?: string,"p_media_id": string }; Returns: Json
                           },
"owner_block_customer":
{ Args: { "p_booking_id": string }; Returns: Json
                           },
"owner_cancel_pending_bulk":
{ Args: { "p_since": string }; Returns: Json
                           },
"owner_cancel_verification":
{ Args: { "p_verification_id": string }; Returns: Json
                           },
"owner_change_slug":
{ Args: { "p_slug": string }; Returns: Json
                           },
"owner_check_slug":
{ Args: { "p_slug": string }; Returns: Json
                           },
"owner_complete_onboarding":
{ Args: { "p_display_name": string,"p_slug": string,"p_terms_version": string }; Returns: Json
                           },
"owner_create_manual_booking":
{ Args: { "p_client": Json,"p_client_id": string,"p_custom": Json,"p_location"?: string,"p_note"?: string,"p_package_id": string,"p_paid_deposit_vnd"?: number,"p_starts_at": string }; Returns: Json
                           },
"owner_create_media_upload":
{ Args: { "p_bytes": number,"p_category_id": number,"p_has_people"?: boolean,"p_height": number,"p_kind": string,"p_mime": string,"p_sha256": string,"p_subjects_consent"?: boolean,"p_width": number }; Returns: Json
                           },
"owner_delete_media":
{ Args: { "p_media_id": string }; Returns: Json
                           },
"owner_finalize_media_upload":
{ Args: { "p_media_id": string }; Returns: Json
                           },
"owner_get_booking_trust":
{ Args: { "p_booking_ids": (string)[] }; Returns: Json
                           },
"owner_get_discovery_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"owner_get_verification":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"owner_list_moderation_notices":
{ Args: { "p_cursor"?: string,"p_limit"?: number }; Returns: Json
                           },
"owner_mark_verification_transfer":
{ Args: { "p_verification_id": string }; Returns: Json
                           },
"owner_record_balance":
{ Args: { "p_amount_vnd": number,"p_booking_id": string }; Returns: Json
                           },
"owner_register_device":
{ Args: { "p_platform": string,"p_token": string }; Returns: Json
                           },
"owner_reorder_media":
{ Args: { "p_ordered_ids": (string)[] }; Returns: Json
                           },
"owner_reply_review":
{ Args: { "p_reply": string,"p_review_id": string }; Returns: Json
                           },
"owner_report":
{ Args: { "p_detail"?: string,"p_reason": string,"p_target_id": string,"p_target_type": string }; Returns: Json
                           },
"owner_request_account_deletion":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"owner_reschedule_booking":
{ Args: { "p_booking_id": string,"p_new_starts_at": string }; Returns: Json
                           },
"owner_rotate_booking_token":
{ Args: { "p_booking_id": string }; Returns: Json
                           },
"owner_set_availability":
{ Args: { "p_rules": Json }; Returns: Json
                           },
"owner_set_avatar":
{ Args: { "p_media_id": string }; Returns: Json
                           },
"owner_set_booking_status":
{ Args: { "p_amount_vnd"?: number,"p_booking_id": string,"p_note"?: string,"p_refund_vnd"?: number,"p_to": string }; Returns: Json
                           },
"owner_set_categories":
{ Args: { "p_category_ids": (number)[] }; Returns: Json
                           },
"owner_set_cover":
{ Args: { "p_media_id": string }; Returns: Json
                           },
"owner_set_discovery":
{ Args: { "p_enabled": boolean }; Returns: Json
                           },
"owner_set_media_hidden":
{ Args: { "p_hidden": boolean,"p_media_id": string }; Returns: Json
                           },
"owner_set_regions":
{ Args: { "p_primary_id": number,"p_region_ids": (number)[] }; Returns: Json
                           },
"owner_start_verification":
{ Args: { "p_method"?: string }; Returns: Json
                           },
"owner_submit_verification":
{ Args: { "p_declared_name"?: string,"p_verification_id": string }; Returns: Json
                           },
"owner_unblock_customer":
{ Args: { "p_block_id": string }; Returns: Json
                           },
"owner_update_bank":
{ Args: { "p_account_name": string,"p_account_no": string,"p_bin": string }; Returns: Json
                           },
"owner_update_media":
{ Args: { "p_alt_text": string,"p_caption": string,"p_category_id": number,"p_media_id": string }; Returns: Json
                           },
"owner_update_public_profile":
{ Args: { "p_style_slugs": (string)[],"p_tagline": string,"p_years_experience": number }; Returns: Json
                           },
"public_claim_paid":
{ Args: { "p_token": string }; Returns: Json
                           },
"public_create_booking":
{ Args: { "p_client": Json,"p_location": string,"p_note": string,"p_package_id": string,"p_privacy_version": string,"p_slug": string,"p_starts_at": string }; Returns: Json
                           },
"public_discover_home":
{ Args: { "p_region_id"?: number }; Returns: Json
                           },
"public_get_booking":
{ Args: { "p_token": string }; Returns: Json
                           },
"public_get_busy":
{ Args: { "p_from": string,"p_slug": string,"p_to": string }; Returns: Json
                           },
"public_get_busy_batch":
{ Args: { "p_from": string,"p_slugs": (string)[],"p_to": string }; Returns: Json
                           },
"public_get_media":
{ Args: { "p_category_id"?: number,"p_cursor"?: number,"p_limit"?: number,"p_slug": string }; Returns: Json
                           },
"public_get_profile":
{ Args: { "p_slug": string }; Returns: Json
                           },
"public_get_reviews":
{ Args: { "p_cursor"?: number,"p_limit"?: number,"p_slug": string }; Returns: Json
                           },
"public_list_catalog":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"public_report_media":
{ Args: { "p_claim_basis": string,"p_contact": string,"p_detail": string,"p_ip_hash": string,"p_media_id": string,"p_reason": string }; Returns: Json
                           },
"public_report_profile":
{ Args: { "p_contact": string,"p_detail": string,"p_reason": string,"p_slug": string }; Returns: Json
                           },
"public_search_photographers":
{ Args: { "p_budget_max"?: number,"p_budget_min"?: number,"p_category_ids"?: (number)[],"p_cursor"?: Json,"p_date"?: string,"p_limit"?: number,"p_query"?: string,"p_region_id"?: number,"p_sort"?: string,"p_with_count"?: boolean }; Returns: Json
                           },
"recently_authenticated":
{ Args: { "p_minutes"?: number }; Returns: boolean
                           },
"refresh_discovery_listing":
{ Args: { "p_owner": string }; Returns: (string)[]
                           },
"review_eligible":
{ Args: { "p_booking_id": string,"p_customer_id": string }; Returns: Json
                           },
"rpc_error":
{ Args: { "p_code": string }; Returns: Json
                           },
"rpc_error_detail":
{ Args: { "p_code": string,"p_codes"?: (string)[],"p_detail"?: string }; Returns: Json
                           },
"storage_can_upload_incoming":
{ Args: { "p_name": string }; Returns: boolean
                           },
"storage_can_upload_verification":
{ Args: { "p_name": string }; Returns: boolean
                           },
"system_anonymize":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_anonymize_customers":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_claim_media_jobs":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"system_claim_notifications":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"system_complete_media_gc":
{ Args: { "p_done": Json }; Returns: Json
                           },
"system_complete_media_job":
{ Args: { "p_results": Json }; Returns: number
                           },
"system_complete_notifications":
{ Args: { "p_invalid_tokens"?: Json,"p_results": Json }; Returns: number
                           },
"system_dispatch_media_gc":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"system_dispatch_media_jobs":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"system_dispatch_notifications":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"system_downgrade_plans":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_enqueue_approval_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_enqueue_hold_expiring":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_enqueue_pending_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_enqueue_review_prompts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_enqueue_tomorrow_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_expire_holds":
{ Args: { "p_owner"?: string }; Returns: number
                           },
"system_expire_moderation_actions":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_expire_verification_rechecks":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_hard_delete":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_hard_delete_customers":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_list_media_gc":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"system_purge":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"system_purge_verification_files":
{ Args: { "p_done"?: (string)[] }; Returns: Json
                           },
"system_rate_limit":
{ Args: { "p_key": string,"p_limit": number,"p_window_seconds": number }; Returns: boolean
                           },
"system_recompute_ratings":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_refresh_availability":
{ Args: { "p_owner": string }; Returns: number
                           },
"system_refresh_dirty_availability":
{ Args: { "p_limit"?: number }; Returns: number
                           },
"system_refresh_listed_availability":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_refresh_listings":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"system_scan_review_risk":
{ Args: Record<PropertyKey, never>; Returns: number
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
