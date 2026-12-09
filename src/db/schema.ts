/**
 * Open Schools database schema.
 *
 * One database serves the whole suite (Assemble, Quad, Fete, Lineup and
 * Progress) so that a family has a single login and the same students,
 * classes and houses are shared by every app.
 *
 * Conventions
 * - Primary keys are short random strings (see `newId()` in ./ids.ts).
 * - Money is always stored as integer cents (AUD) — never floats.
 * - Timestamps are stored as milliseconds and surface as JS `Date`s.
 * - Calendar-day values (attendance dates, absence ranges) are ISO
 *   `YYYY-MM-DD` strings in the school's local timezone.
 * - "Audience" columns describe who can see something:
 *     audienceType = 'school' | 'staff' | 'year' | 'class' | 'house'
 *     audienceId   = null for school/staff, the year number as text for
 *                    'year', or the class / house id.
 */
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/**
 * Creation time, set by the app (not the database) so the app's clock is the
 * source of truth — including the demo clock. Drizzle prefers a column's SQL
 * default over `$defaultFn`, so none is declared here. (Databases created by
 * the first migration still carry an SQL default; it's never used by the app.)
 */
const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());

export type Role = "admin" | "staff" | "parent" | "student";
export type AudienceType = "school" | "staff" | "year" | "class" | "house";

/* ------------------------------------------------------------------ */
/* Core: schools, people, classes                                      */
/* ------------------------------------------------------------------ */

export const schools = sqliteTable("schools", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  shortName: text("short_name").notNull(),
  slug: text("slug").notNull().unique(),
  suburb: text("suburb"),
  state: text("state").notNull().default("VIC"),
  timezone: text("timezone").notNull().default("Australia/Melbourne"),
  phone: text("phone"),
  email: text("email"),
  /** ABN shown on receipts. */
  abn: text("abn"),
  createdAt: createdAt(),
});

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    name: text("name").notNull(),
    /** Optional display title e.g. "Principal", "Year 3 teacher". */
    title: text("title"),
    phone: text("phone"),
    passwordHash: text("password_hash").notNull(),
    role: text("role").$type<Role>().notNull(),
    disabled: integer("disabled", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export const sessions = sqliteTable(
  "sessions",
  {
    /** SHA-256 hash of the session token (the raw token only lives in the cookie). */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const houses = sqliteTable("houses", {
  id: text("id").primaryKey(),
  schoolId: text("school_id")
    .notNull()
    .references(() => schools.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  /** A Primer label colour scheme name e.g. "blue", "green", "red", "yellow". */
  color: text("color").notNull().default("blue"),
});

export const classes = sqliteTable(
  "classes",
  {
    id: text("id").primaryKey(),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    /** e.g. "3B" or "Foundation K". */
    name: text("name").notNull(),
    /** 0 = Foundation / Prep / Kindergarten, 1–12 = Year 1–12. */
    yearLevel: integer("year_level").notNull(),
    teacherId: text("teacher_id").references(() => users.id, {
      onDelete: "set null",
    }),
    room: text("room"),
  },
  (t) => [index("classes_school_idx").on(t.schoolId)],
);

export const students = sqliteTable(
  "students",
  {
    id: text("id").primaryKey(),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    /** Optional login for older students. */
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    preferredName: text("preferred_name"),
    classId: text("class_id").references(() => classes.id, {
      onDelete: "set null",
    }),
    houseId: text("house_id").references(() => houses.id, {
      onDelete: "set null",
    }),
    yearLevel: integer("year_level").notNull(),
    dateOfBirth: text("date_of_birth"),
    /** Medical / dietary notes visible to staff only. */
    medicalNotes: text("medical_notes"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    index("students_school_idx").on(t.schoolId),
    index("students_class_idx").on(t.classId),
  ],
);

/** Links parent/carer accounts to the students they are responsible for. */
export const guardians = sqliteTable(
  "guardians",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    relationship: text("relationship").notNull().default("Parent"),
    /** Receives formal correspondence and is the default payer. */
    isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.studentId] }),
    index("guardians_student_idx").on(t.studentId),
  ],
);

/* ------------------------------------------------------------------ */
/* Payments (shared by Assemble charges and Fete donations)            */
/* ------------------------------------------------------------------ */

export type PaymentStatus = "pending" | "succeeded" | "failed" | "cancelled";
export type PaymentPurpose = "charges" | "donation";

export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    /** 'demo' (simulated, no money moves) or 'stripe'. */
    provider: text("provider").notNull(),
    /** Provider's reference, e.g. Stripe Checkout Session id. */
    providerRef: text("provider_ref"),
    purpose: text("purpose").$type<PaymentPurpose>().notNull(),
    description: text("description").notNull(),
    amountCents: integer("amount_cents").notNull(),
    status: text("status").$type<PaymentStatus>().notNull().default("pending"),
    payerUserId: text("payer_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    payerName: text("payer_name"),
    payerEmail: text("payer_email"),
    /** Where to send the payer once the payment completes. */
    returnPath: text("return_path").notNull().default("/"),
    createdAt: createdAt(),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("payments_school_idx").on(t.schoolId)],
);

/* ------------------------------------------------------------------ */
/* Assemble: notices, calendar, permission & payments, attendance      */
/* ------------------------------------------------------------------ */

export const notices = sqliteTable(
  "notices",
  {
    id: text("id").primaryKey(),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    /** Plain text with blank-line paragraphs; rendered safely (no HTML). */
    body: text("body").notNull(),
    category: text("category").notNull().default("general"),
    audienceType: text("audience_type").$type<AudienceType>().notNull(),
    audienceId: text("audience_id"),
    pinned: integer("pinned", { mode: "boolean" }).notNull().default(false),
    /** Families must tap "I've read this" — read receipts are tracked. */
    requiresAck: integer("requires_ack", { mode: "boolean" })
      .notNull()
      .default(false),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }).notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("notices_school_idx").on(t.schoolId, t.publishedAt)],
);

export const noticeReads = sqliteTable(
  "notice_reads",
  {
    noticeId: text("notice_id")
      .notNull()
      .references(() => notices.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    readAt: integer("read_at", { mode: "timestamp_ms" }).notNull(),
    acknowledgedAt: integer("acknowledged_at", { mode: "timestamp_ms" }),
  },
  (t) => [primaryKey({ columns: [t.noticeId, t.userId] })],
);

export type EventCategory =
  | "event"
  | "excursion"
  | "sport"
  | "meeting"
  | "holiday"
  | "term";

export const events = sqliteTable(
  "events",
  {
    id: text("id").primaryKey(),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    location: text("location"),
    startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
    endsAt: integer("ends_at", { mode: "timestamp_ms" }).notNull(),
    allDay: integer("all_day", { mode: "boolean" }).notNull().default(false),
    category: text("category").$type<EventCategory>().notNull().default("event"),
    audienceType: text("audience_type").$type<AudienceType>().notNull(),
    audienceId: text("audience_id"),
    createdBy: text("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [index("events_school_idx").on(t.schoolId, t.startsAt)],
);

/**
 * Something families must respond to: an excursion that needs consent and
 * payment, a camp deposit, a levy, or a consent-only form (amount 0).
 */
export const paymentItems = sqliteTable(
  "payment_items",
  {
    id: text("id").primaryKey(),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    category: text("category").notNull().default("excursion"),
    /** Per-student amount in cents. 0 = consent only. */
    amountCents: integer("amount_cents").notNull().default(0),
    requiresConsent: integer("requires_consent", { mode: "boolean" })
      .notNull()
      .default(false),
    dueAt: integer("due_at", { mode: "timestamp_ms" }),
    eventId: text("event_id").references(() => events.id, {
      onDelete: "set null",
    }),
    audienceType: text("audience_type").$type<AudienceType>().notNull(),
    audienceId: text("audience_id"),
    closed: integer("closed", { mode: "boolean" }).notNull().default(false),
    createdBy: text("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [index("payment_items_school_idx").on(t.schoolId)],
);

export type ChargeStatus = "unpaid" | "paid" | "waived";
export type ConsentStatus = "pending" | "granted" | "declined";

/** One row per student a payment item applies to. */
export const studentCharges = sqliteTable(
  "student_charges",
  {
    id: text("id").primaryKey(),
    itemId: text("item_id")
      .notNull()
      .references(() => paymentItems.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    status: text("status").$type<ChargeStatus>().notNull().default("unpaid"),
    /** null when the item does not require consent. */
    consent: text("consent").$type<ConsentStatus>(),
    consentBy: text("consent_by").references(() => users.id, {
      onDelete: "set null",
    }),
    consentAt: integer("consent_at", { mode: "timestamp_ms" }),
    paymentId: text("payment_id").references(() => payments.id, {
      onDelete: "set null",
    }),
    paidAt: integer("paid_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("student_charges_item_student_idx").on(t.itemId, t.studentId),
    index("student_charges_student_idx").on(t.studentId),
    index("student_charges_payment_idx").on(t.paymentId),
  ],
);

export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export const attendance = sqliteTable(
  "attendance",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    /** YYYY-MM-DD in school local time. */
    date: text("date").notNull(),
    status: text("status").$type<AttendanceStatus>().notNull(),
    note: text("note"),
    recordedBy: text("recorded_by").references(() => users.id, {
      onDelete: "set null",
    }),
    recordedAt: integer("recorded_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    uniqueIndex("attendance_student_date_idx").on(t.studentId, t.date),
    index("attendance_date_idx").on(t.date),
  ],
);

export type AbsenceReason =
  | "illness"
  | "medical"
  | "family"
  | "holiday"
  | "other";

/** Parent-submitted absence notes (in advance or after the fact). */
export const absenceNotes = sqliteTable(
  "absence_notes",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    submittedBy: text("submitted_by")
      .notNull()
      .references(() => users.id),
    fromDate: text("from_date").notNull(),
    toDate: text("to_date").notNull(),
    reason: text("reason").$type<AbsenceReason>().notNull(),
    note: text("note"),
    status: text("status")
      .$type<"submitted" | "approved">()
      .notNull()
      .default("submitted"),
    reviewedBy: text("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [index("absence_notes_student_idx").on(t.studentId)],
);

/* ------------------------------------------------------------------ */
/* Quad: community spaces and messages                                 */
/* ------------------------------------------------------------------ */

export type SpaceKind = "announcements" | "school" | "year" | "class" | "group" | "direct";

export const quadSpaces = sqliteTable(
  "quad_spaces",
  {
    id: text("id").primaryKey(),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    /** A single emoji shown next to the space name. */
    emoji: text("emoji").notNull().default("💬"),
    kind: text("kind").$type<SpaceKind>().notNull(),
    /**
     * For school/year/class spaces membership is automatic from the
     * audience; group and direct spaces use explicit quad_members rows.
     */
    audienceType: text("audience_type").$type<AudienceType>(),
    audienceId: text("audience_id"),
    /** 'open' groups can be joined by anyone; 'private' are invite only. */
    visibility: text("visibility").$type<"open" | "private">().notNull().default("open"),
    /** 'staff' = only staff/moderators may post (announcement style). */
    postingPolicy: text("posting_policy")
      .$type<"everyone" | "staff">()
      .notNull()
      .default("everyone"),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    createdBy: text("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [index("quad_spaces_school_idx").on(t.schoolId)],
);

export const quadMembers = sqliteTable(
  "quad_members",
  {
    spaceId: text("space_id")
      .notNull()
      .references(() => quadSpaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<"member" | "moderator">().notNull().default("member"),
    /** Used for unread counts. Also present for auto-membership spaces. */
    lastReadAt: integer("last_read_at", { mode: "timestamp_ms" }),
    muted: integer("muted", { mode: "boolean" }).notNull().default(false),
    joinedAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.spaceId, t.userId] }),
    index("quad_members_user_idx").on(t.userId),
  ],
);

export const quadMessages = sqliteTable(
  "quad_messages",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id")
      .notNull()
      .references(() => quadSpaces.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => users.id),
    body: text("body").notNull(),
    /** Set for thread replies. */
    parentId: text("parent_id"),
    pinned: integer("pinned", { mode: "boolean" }).notNull().default(false),
    editedAt: integer("edited_at", { mode: "timestamp_ms" }),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
    deletedBy: text("deleted_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    index("quad_messages_space_idx").on(t.spaceId, t.createdAt),
    index("quad_messages_parent_idx").on(t.parentId),
  ],
);

export const quadReactions = sqliteTable(
  "quad_reactions",
  {
    messageId: text("message_id")
      .notNull()
      .references(() => quadMessages.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull(),
  },
  (t) => [primaryKey({ columns: [t.messageId, t.userId, t.emoji] })],
);

export const quadReports = sqliteTable("quad_reports", {
  id: text("id").primaryKey(),
  messageId: text("message_id")
    .notNull()
    .references(() => quadMessages.id, { onDelete: "cascade" }),
  reporterId: text("reporter_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  status: text("status").$type<"open" | "resolved">().notNull().default("open"),
  resolvedBy: text("resolved_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Fete: fundraising campaigns                                         */
/* ------------------------------------------------------------------ */

export const feteCampaigns = sqliteTable("fete_campaigns", {
  id: text("id").primaryKey(),
  schoolId: text("school_id")
    .notNull()
    .references(() => schools.id, { onDelete: "cascade" }),
  /** Used in public URLs: /give/<slug> */
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  tagline: text("tagline"),
  description: text("description"),
  /** What the money will be spent on — shown to donors. */
  cause: text("cause"),
  eventDate: text("event_date"),
  startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
  endsAt: integer("ends_at", { mode: "timestamp_ms" }).notNull(),
  goalCents: integer("goal_cents").notNull(),
  defaultStudentGoalCents: integer("default_student_goal_cents")
    .notNull()
    .default(10000),
  /** Points earned for every whole dollar raised. */
  pointsPerDollar: integer("points_per_dollar").notNull().default(1),
  status: text("status").$type<"draft" | "live" | "closed">().notNull().default("draft"),
  createdBy: text("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: createdAt(),
});

/** Reward levels a student unlocks as they raise more. */
export const fetePrizeTiers = sqliteTable("fete_prize_tiers", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id")
    .notNull()
    .references(() => feteCampaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  emoji: text("emoji").notNull().default("🎁"),
  thresholdCents: integer("threshold_cents").notNull(),
  description: text("description"),
});

export const feteParticipants = sqliteTable(
  "fete_participants",
  {
    id: text("id").primaryKey(),
    campaignId: text("campaign_id")
      .notNull()
      .references(() => feteCampaigns.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    /** Short, unguessable public code for the student's page & QR code. */
    code: text("code").notNull().unique(),
    goalCents: integer("goal_cents").notNull(),
    /** A short message from the student / family shown on their page. */
    pitch: text("pitch"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("fete_participants_campaign_student_idx").on(
      t.campaignId,
      t.studentId,
    ),
  ],
);

export const feteDonations = sqliteTable(
  "fete_donations",
  {
    id: text("id").primaryKey(),
    campaignId: text("campaign_id")
      .notNull()
      .references(() => feteCampaigns.id, { onDelete: "cascade" }),
    /** null = donated to the school's general campaign page. */
    participantId: text("participant_id").references(() => feteParticipants.id, {
      onDelete: "set null",
    }),
    amountCents: integer("amount_cents").notNull(),
    donorName: text("donor_name").notNull(),
    donorEmail: text("donor_email"),
    message: text("message"),
    /** Hide the donor's name on public pages. */
    anonymous: integer("anonymous", { mode: "boolean" }).notNull().default(false),
    method: text("method").$type<"online" | "cash">().notNull().default("online"),
    status: text("status")
      .$type<"pending" | "succeeded" | "failed">()
      .notNull()
      .default("pending"),
    paymentId: text("payment_id").references(() => payments.id, {
      onDelete: "set null",
    }),
    recordedBy: text("recorded_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    index("fete_donations_campaign_idx").on(t.campaignId, t.status),
    index("fete_donations_participant_idx").on(t.participantId),
    index("fete_donations_payment_idx").on(t.paymentId),
  ],
);

/** Manual bonus (or penalty) points, e.g. "Best costume — 3B +50". */
export const fetePointAwards = sqliteTable("fete_point_awards", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id")
    .notNull()
    .references(() => feteCampaigns.id, { onDelete: "cascade" }),
  targetType: text("target_type")
    .$type<"student" | "class" | "year" | "house">()
    .notNull(),
  /** participant id, class id, year number (as text) or house id. */
  targetId: text("target_id").notNull(),
  points: integer("points").notNull(),
  reason: text("reason").notNull(),
  awardedBy: text("awarded_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Lineup: class placement for next year                               */
/* ------------------------------------------------------------------ */

export type PlacementStatus = "collecting" | "arranging" | "final";

/**
 * A placement round: sorting one year level's students into next year's
 * classes, e.g. "2027 classes · Year 4" (current Year 3 → 4A, 4B).
 */
export const placementRounds = sqliteTable(
  "placement_rounds",
  {
    id: text("id").primaryKey(),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** The students' current year level (0 = Foundation). */
    fromYearLevel: integer("from_year_level").notNull(),
    /** Names of next year's classes, in order, as a JSON array e.g. ["4A","4B"]. */
    classNames: text("class_names", { mode: "json" }).$type<string[]>().notNull(),
    /** How many friends each student may nominate (0 turns nominations off). */
    friendsPerStudent: integer("friends_per_student").notNull().default(3),
    /** Students can nominate friends while true. */
    studentsOpen: integer("students_open", { mode: "boolean" }).notNull().default(true),
    /** Families can send a private note about their child while true. */
    familiesOpen: integer("families_open", { mode: "boolean" }).notNull().default(true),
    status: text("status").$type<PlacementStatus>().notNull().default("collecting"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    finalisedAt: integer("finalised_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("placement_rounds_school_idx").on(t.schoolId)],
);

/**
 * One row per student in a round: what teachers know about them (used to
 * balance classes) and which class they are currently placed in.
 */
export const placementStudents = sqliteTable(
  "placement_students",
  {
    roundId: text("round_id")
      .notNull()
      .references(() => placementRounds.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    /** Optional, only used to balance classes: 'f' | 'm' | 'x'. */
    gender: text("gender").$type<"f" | "m" | "x">(),
    /** 1 = working towards, 2 = at level, 3 = above level. */
    academic: integer("academic"),
    learningSupport: integer("learning_support", { mode: "boolean" }).notNull().default(false),
    /** Needs a calm, structured room / extra behaviour support. */
    behaviour: integer("behaviour", { mode: "boolean" }).notNull().default(false),
    /** English as an additional language. */
    eal: integer("eal", { mode: "boolean" }).notNull().default(false),
    /** Staff-only notes (never shown to families). */
    notes: text("notes"),
    /** Index into the round's classNames; null = not placed yet. */
    placedClass: integer("placed_class"),
    /** Locked placements are never moved by auto-arrange. */
    locked: integer("locked", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.roundId, t.studentId] })],
);

export type PlacementLinkKind = "friend" | "together" | "apart";

/**
 * Relationships between two students in a round:
 * - friend: the student nominated `otherId` (directional, ranked)
 * - together / apart: a staff rule (stored once per pair)
 */
export const placementLinks = sqliteTable(
  "placement_links",
  {
    id: text("id").primaryKey(),
    roundId: text("round_id")
      .notNull()
      .references(() => placementRounds.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    otherId: text("other_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    kind: text("kind").$type<PlacementLinkKind>().notNull(),
    /** 1 = first choice (friends only). */
    rank: integer("rank").notNull().default(1),
    /** Why a staff rule exists (staff only). */
    reason: text("reason"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("placement_links_round_idx").on(t.roundId, t.kind)],
);

/** A private note from a family to the school about their child's placement. */
export const placementRequests = sqliteTable(
  "placement_requests",
  {
    id: text("id").primaryKey(),
    roundId: text("round_id")
      .notNull()
      .references(() => placementRounds.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    /** Staff tick a note off once they've taken it into account. */
    considered: integer("considered", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("placement_requests_round_idx").on(t.roundId, t.studentId)],
);

/* ------------------------------------------------------------------ */
/* Progress: learning growth, wellbeing and mentoring over the years   */
/* ------------------------------------------------------------------ */

/**
 * - naplan:  a NAPLAN result for one domain (score = scaled score,
 *            level = proficiency level)
 * - pat:     a PAT result (subject "Reading" | "Maths"; score = scale score)
 * - grade:   a teacher's report grade for a subject (level = "A".."E")
 */
export type AssessmentKind = "naplan" | "pat" | "grade";
export type NaplanLevel = "exceeding" | "strong" | "developing" | "needs_support";

export const assessments = sqliteTable(
  "assessments",
  {
    id: text("id").primaryKey(),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    kind: text("kind").$type<AssessmentKind>().notNull(),
    /** NAPLAN domain ("Reading", "Numeracy"…), PAT test or report subject. */
    subject: text("subject").notNull(),
    /** YYYY-MM-DD the assessment was sat / the report was issued. */
    takenOn: text("taken_on").notNull(),
    /** The student's year level at the time. */
    yearLevel: integer("year_level").notNull(),
    /** Scale or scaled score (PAT, NAPLAN); null for grades. */
    score: integer("score"),
    /** NAPLAN proficiency level or report grade. */
    level: text("level"),
    /** e.g. "2026 Semester 1" for report grades. */
    period: text("period"),
    source: text("source").$type<"import" | "manual">().notNull().default("manual"),
    createdAt: createdAt(),
  },
  (t) => [
    index("assessments_student_idx").on(t.studentId, t.kind),
    index("assessments_school_idx").on(t.schoolId, t.kind, t.takenOn),
  ],
);

/** A short weekly "how are you going?" check-in, by the student or a teacher. */
export const wellbeingCheckins = sqliteTable(
  "wellbeing_checkins",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    /** Monday of the week, YYYY-MM-DD. */
    weekOf: text("week_of").notNull(),
    /** 1 (really tough) … 5 (great). */
    mood: integer("mood").notNull(),
    /** Optional words from the student; visible to staff only. */
    note: text("note"),
    recordedBy: text("recorded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("wellbeing_student_week_idx").on(t.studentId, t.weekOf)],
);

export type MentorNoteCategory = "academic" | "wellbeing" | "behaviour" | "family" | "goal";

/** Staff-only mentoring and pastoral notes about a student. */
export const mentorNotes = sqliteTable(
  "mentor_notes",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
    category: text("category").$type<MentorNoteCategory>().notNull(),
    body: text("body").notNull(),
    /** Optional YYYY-MM-DD to check in again. */
    followUpOn: text("follow_up_on"),
    resolved: integer("resolved", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("mentor_notes_student_idx").on(t.studentId)],
);

export type School = typeof schools.$inferSelect;
export type User = typeof users.$inferSelect;
export type Student = typeof students.$inferSelect;
export type SchoolClass = typeof classes.$inferSelect;
export type House = typeof houses.$inferSelect;
export type Payment = typeof payments.$inferSelect;
