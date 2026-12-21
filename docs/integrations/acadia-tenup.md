# ACADIA ↔ TenUp integration, version 1

TenUp's chapter practice runs inside ACADIA. A student taps **Practise** on a Maths topic in
ACADIA's Syllabus; TenUp opens already signed in, in the right class; when the student finishes
TenUp's chapter check, ACADIA ticks the topic and awards its XP.

The same file lives in both repositories (`docs/integrations/acadia-tenup.md`). Change both together.

## 1. Launch: ACADIA → TenUp

ACADIA's backend makes a short-lived signed note and the app opens:

```
https://tenup.concept-edu.com/partner/acadia/launch?t=<token>
```

`<token>` is a compact JWT, `HS256`, signed with the shared secret `ACADIA_TENUP_LAUNCH_SECRET`
(at least 32 random bytes, kept on both servers, never in the app).

| Claim | Meaning |
| --- | --- |
| `iss` | `"acadia"` |
| `aud` | `"tenup"` |
| `iat`, `exp` | Unix seconds. `exp - iat` at most 300 (ACADIA uses 120). TenUp allows 60 s clock skew. |
| `jti` | A fresh UUID. TenUp accepts each one once. |
| `sub` | ACADIA student id (UUID). |
| `school` | ACADIA tenant id (UUID). |
| `grade` | The student's class, 6 to 10 (TenUp's grades). |
| `section` | ACADIA class-section id (UUID). |
| `section_label` | What the school calls it, e.g. `"7-B"` (1–20 chars). |
| `name` | The student's first name only (1–40 chars). |
| `chapter` | Optional. TenUp chapter code, e.g. `"MATHS_7-03"`: subject code, dash, two-digit chapter number. |

What TenUp does:

1. Checks the signature, `iss`, `aud`, times and that `jti` is new. Any failure: an error page, nothing created.
   One exception: the same browser (a hash of its address and user agent) may load the same note again
   within 60 s, and is signed in without anything being made twice. On Android, a link that leaves an
   installed web app is handed to Chrome, which requests it a second time.
2. Finds the TenUp school linked to `school`. A school is linked once, by TenUp (table `partner_schools`).
   Not linked: "This school isn't connected to TenUp yet."
3. Finds the TenUp section for `section`, or creates it in that school: label `"Class <section_label>"`,
   the grade's Maths subject, open until the school's trial end.
4. Finds the TenUp student for `sub`, or creates one (no email, no Google account) and enrols them in
   the section as a school-enrolled student (rule 4: the school's data agreement covers them).
5. Signs the student in and opens the chapter: its check, started if need be. Without `chapter`, TenUp's Home.

Inside ACADIA, TenUp hides its own header, menu and sign-out, so it reads as part of ACADIA. Its header has
**Back to ACADIA**, and TenUp's own home is never shown: any "back to home" closes the TenUp window, or,
where it can't close, goes to ACADIA's Learn tab (`ACADIA_APP_URL`, default `https://app.concept-edu.com`).

## 2. Results: TenUp → ACADIA

When a student linked to ACADIA finishes a chapter check, TenUp POSTs:

```
POST <ACADIA_BASE_URL>/api/integrations/tenup/results
Content-Type: application/json
X-TenUp-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>" with ACADIA_TENUP_RESULTS_SECRET>
```

```json
{
  "v": 1,
  "event_id": "2b7c…",
  "type": "chapter_check.completed",
  "student": "<ACADIA student id>",
  "school": "<ACADIA tenant id>",
  "chapter": "MATHS_7-03",
  "chapter_name": "A Peek Beyond the Point",
  "score": 7,
  "max": 10,
  "completed_at": "2026-12-16T09:12:00Z"
}
```

What ACADIA does:

1. Rejects a bad signature or a `t` more than 300 s from now (401). Rejects a body that isn't version 1 (400).
2. Ignores an `event_id` it has seen before (200, nothing changes).
3. Stores the result (latest per student and chapter is what the Syllabus shows).
4. Finds the student's topics for that chapter (see 3; a school may list a chapter twice). If the score
   is at least `PASS_PERCENT` (60%), each is completed and approved and its XP is awarded, once. Below
   that, the score is shown and the topics stay open.
5. Answers 200 `{"ok": true}`.

TenUp sends once, inline, with a 5-second timeout. A failed send is logged; resending is a follow-up.

## 3. Which ACADIA topic is which TenUp chapter

ACADIA topics are typed in by each school. A topic's `tenup_chapter` column says which TenUp chapter it is.
When it is empty, ACADIA matches by class, subject (Maths: `MATH`, `MATHS`, `MATHEMATICS`) and chapter
name, ignoring case, punctuation and a leading "Chapter N". Only matched topics show **Practise**.
A school admin sets or clears it with `PUT /api/admin/tenup/topics/{id}` `{"tenupChapter": "MATHS_7-03"}`
(the chapter must be TenUp's for the topic's class).

TenUp's chapter list for matching is `backend/src/main/resources/tenup/chapters.json` in ACADIA,
generated from TenUp's content packs.

## 4. Secrets and settings

| Setting | Where | Notes |
| --- | --- | --- |
| `ACADIA_TENUP_LAUNCH_SECRET` | ACADIA and TenUp | Same value on both. |
| `ACADIA_TENUP_RESULTS_SECRET` | ACADIA and TenUp | Same value on both, different from the launch secret. |
| `ACADIA_BASE_URL` | TenUp | Where results go, e.g. `https://portal.concept-edu.com`. |
| `ACADIA_APP_URL` | TenUp | Optional. Where "Back to ACADIA" goes; default `https://app.concept-edu.com`. |
| `TENUP_BASE_URL` | ACADIA | `https://tenup.concept-edu.com`. |

Without the secrets, both sides switch the integration off: no Practise button, launch refused, no results sent.

## 5. Privacy

TenUp receives only ids, the class, the section label and a first name. It never sends a name to a
model (rule 5). Results carry ids and scores only.
