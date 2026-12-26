export type BeverageOption = {
  id: string;
  name: string;
  availableQuantity: number;
  selectedQuantity: number;
};

export type DelegatedModule = 'tasks' | 'guest_rsvp' | 'budget_suppliers' | 'invitations_studio' | 'guest_checkin';

export type GuestProfile = {
  id: string;
  fullName: string;
  tableNumber: number | null;
  tableName: string;
  attending: boolean | null;
  brunchAttending: boolean;
  mealChoice: 'beef' | 'fish' | 'vegetarian' | null;
  dietaryNotes: string;
  songRequest: string;
  rsvpUpdatedAt: string | null;
  rsvpDeclineReason: string;
  rsvpDecisionDeadlineAt: string | null;
};

export type InvitationPortal = {
  guest: GuestProfile;
  wedding: {
    name: string;
    eventDate: string | null;
    brideName: string;
    groomName: string;
    eventTime: string;
    venue: string;
    address: string;
    dressCode: string;
    transport: string;
    venueLatitude: number | null;
    venueLongitude: number | null;
  };
  collaboration: {
    weddingId: string;
    isDelegate: boolean;
    modules: DelegatedModule[];
    canEditSelectedModules: boolean;
  };
  beverageOptions: BeverageOption[];
  ticket: {
    qrDataUrl: string;
    lookupPath: string;
    checkInCode: string;
  };
};

export type WeddingTask = {
  id: string;
  title: string;
  description: string;
  assignedGuestId: string | null;
  dueAt: string | null;
  status: 'pending' | 'in_progress' | 'completed';
  updatedAt: string;
  createdAt: string;
};

export type WeddingChatMessage = {
  id: string;
  senderName: string;
  senderType: 'guest' | 'couple';
  isMine: boolean;
  body: string;
  createdAt: string;
  type: 'text' | 'voice' | 'sticker';
  stickerKey: string | null;
  replyTo: {
    id: string;
    senderName: string;
    body: string;
  } | null;
  audioDurationSeconds: number | null;
  audioUrl: string | null;
  audioUrlExpiresAt: number | null;
  deliveryStatus?: 'sending' | 'failed';
};

export type WeddingCollaborationSummary = {
  guests: Array<{
    id: string;
    fullName: string;
    email: string | null;
    invitationActive: boolean;
    attending: boolean | null;
    delegatedModules: DelegatedModule[];
    canEditSelectedModules: boolean;
  }>;
  members: Array<{ email: string; createdAt: string }>;
  pendingInvitations: Array<{ email: string; expiresAt: string; createdAt: string }>;
  tasks: WeddingTask[];
  modules: DelegatedModule[];
};

export type GuestSessionResponse = InvitationPortal & {
  accessToken: string;
};

export type GuestListEntry = {
  id: string;
  full_name: string;
  email: string | null;
  table_number: number | null;
  table_id: string | null;
  table_name: string;
  attending: boolean | null;
  brunch_attending: boolean;
  rsvp_updated_at: string | null;
  invitation_active: boolean;
  meal_choice: 'beef' | 'fish' | 'vegetarian' | null;
  dietary_notes: string;
  song_request: string;
  rsvp_decline_reason: string;
  rsvp_decision_deadline_at: string | null;
  rsvp_confirmed_at: string | null;
  invitation_email_status: 'not_scheduled' | 'scheduled' | 'sending' | 'sent' | 'failed';
  invitation_email_scheduled_at: string | null;
  invitation_email_sent_at: string | null;
  invitation_email_error_code: string;
  invitation_email_subject: string;
  invitation_email_text: string;
};

export type BeverageStock = {
  id: string;
  name: string;
  stockQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
};

export type WeddingSummary = {
  id: string;
  name: string;
  event_date: string | null;
};

export type WeddingExpense = {
  id: string;
  category: string;
  vendorName: string;
  description: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string | null;
  notes: string;
  createdAt: string;
  payments: Array<{
    id: string;
    amount: number;
    paidAt: string;
    note: string;
  }>;
};

export type WeddingBudget = {
  currencyCode: string;
  summary: {
    totalAmount: number;
    committedAmount: number;
    paidAmount: number;
    remainingToPay: number;
    availableAmount: number;
  };
  expenses: WeddingExpense[];
};

export type StudioZone = 'Photo' | 'Noms' | 'Date' | 'Sceau';

export type StudioDocument = {
  names: string;
  eventDate: string;
  activeZone: StudioZone;
  photoFilter: boolean;
  newBadge: boolean;
};

export type StudioTemplate = {
  slug: string;
  name: string;
  version: string;
  definition: Record<string, unknown>;
  isActive: boolean;
  hasAsset?: boolean;
  isNew?: boolean;
  updatedAt?: string;
};

export type StudioProject = {
  templateSlug: string;
  document: StudioDocument;
  isPublished: boolean;
  publishedAt: string | null;
  updatedAt: string | null;
};

export type WeddingTable = {
  id: string;
  name: string;
  capacity: number | null;
  createdAt: string;
};

export type InvitationProjectDocument = {
  brideName: string;
  groomName: string;
  eventDate: string;
  dateLabel: string;
  eventTime: string;
  venue: string;
  address: string;
  rsvpContact: string;
  dressCode: string;
  transport: string;
  venueLatitude: number | null;
  venueLongitude: number | null;
  photoPath: string;
  photoUrl: string;
  layerOffsets: Record<string, { x: number; y: number }>;
};

export type InvitationProject = {
  templateSlug: string;
  document: InvitationProjectDocument;
  completedStep: number;
  isFinalized: boolean;
  updatedAt: string | null;
};

export type StudioAsset = {
  id: string;
  name: string;
  assetType: 'photo' | 'font' | 'ornament';
  assetUrl: string;
  createdAt: string;
};

export type RsvpSubmission = {
  attending: boolean;
  brunchAttending: boolean;
  mealChoice: 'beef' | 'fish' | 'vegetarian';
  dietaryNotes: string;
  songRequest: string;
  declineReason: string;
  beverages: Array<{ beverageOptionId: string; quantity: number }>;
};
