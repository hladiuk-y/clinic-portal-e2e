# Checklist coverage

Which test checklist items are covered by autotests. IDs match the manual test checklist. Test titles start with the same ID, so `npx playwright test -g LG-015` runs one item.

Automated: **Yes** fully, **Partly** some steps (see note), **No** manual only, empty = not done yet.

## Summary

| Tab | Checks | Yes | Partly |
|---|---|---|---|
| Login & Navigation | 22 | 16 | 4 |
| Appointments | 71 | 41 | 4 |
| Patients | 39 | 32 | 2 |
| Reminders | 40 | 17 | 5 |
| User Management | 27 | 15 | 3 |
| Clinic Settings | 57 | 31 | 4 |
| AI Assistant | 51 | 0 | 0 |
| Widget | 23 | 6 | 3 |

## Login & Navigation

| ID | Section | Check | Automated | Autotest |
|---|---|---|---|---|
| LG-001 | Login | Precondition: user with Admin role exists<br>1. Open https://app.example.com/login<br>2. Enter valid email and password<br>3. Click Log in | Yes | auth/login-navigation.spec.ts |
| LG-002 | Login | 1. Open http://app.example.com/login (HTTP)<br>2. Try to log in | Yes | smoke/login-page.spec.ts |
| LG-003 | Login | 1. Enter valid email and wrong password<br>2. Click Log in | Yes | auth/login-navigation.spec.ts |
| LG-004 | Login | 1. Enter non-existing email<br>2. Click Log in | Yes | smoke/login-page.spec.ts |
| LG-005 | Login | 1. Leave Email and Password empty<br>2. Click Log in | Yes | smoke/login-page.spec.ts |
| LG-006 | Login | 1. Enter invalid email format (e.g. test@, test.com)<br>2. Click Log in | Yes | smoke/login-page.spec.ts |
| LG-007 | Login | 1. Click the eye icon in Password | Yes | smoke/login-page.spec.ts |
| LG-008 | Login | 1. Click Forgot password?<br>2. Enter registered email and submit | Partly | smoke/login-page.spec.ts: reset dialog + validation; email and link are manual |
| LG-009 | Login | 1. Open reset link a second time / after expiry | No |  |
| LG-010 | Login | 1. Click Terms of Use and Privacy Policy | Yes | smoke/login-page.spec.ts |
| LG-011 | Login | 1. Check left side of login page | Yes | smoke/login-page.spec.ts |
| LG-012 | Session | Precondition: user is logged in<br>1. Click Sign out in profile menu | Yes | auth/login-navigation.spec.ts |
| LG-013 | Session | 1. Open /appointments directly without login | Yes | smoke/login-page.spec.ts + auth/login-navigation.spec.ts |
| LG-014 | Session | Precondition: user is logged in<br>1. Leave app idle / open in second tab | Partly | auth/login-navigation.spec.ts: second tab, cleared session; idle timeout is manual |
| LG-015 | Navigation | Precondition: user is logged in<br>1. Click each item in top menu: Analytics, Appointments, Patients, Reminders, User Management, Clinic | Yes | auth/login-navigation.spec.ts |
| LG-016 | Navigation | 1. Make browser window narrow | Yes | auth/login-navigation.spec.ts |
| LG-017 | Navigation | 1. Check browser tab title on each page | Yes | auth/login-navigation.spec.ts |
| LG-018 | Profile | 1. Open profile menu<br>2. Check Name, Email, Phone, Role | Yes | auth/login-navigation.spec.ts |
| LG-019 | Profile | 1. Click Edit in profile<br>2. Change Name / Phone and save | No |  |
| LG-020 | Roles | Precondition: users with roles Admin, Doctor, Staff exist<br>1. Log in as each role<br>2. Check available menu items and actions | Partly | auth/login-navigation.spec.ts: needs DOCTOR_/STAFF_ creds; access rules not defined |
| LG-021 | Analytics | 1. Open Analytics<br>2. Change date range | Partly | auth/login-navigation.spec.ts: page + API status; date range is manual |
| LG-022 | General | 1. Open DevTools Console while walking through pages | Yes | smoke/login-page.spec.ts + auth/login-navigation.spec.ts |

## Appointments

| ID | Section | Check | Automated | Autotest |
|---|---|---|---|---|
| AP-001 | Views | 1. Open Appointments<br>2. Switch Day / Week / Month / List | Yes | auth/appointments.spec.ts |
| AP-002 | Views | 1. In Day/Week/Month click Previous / Current / Next | Yes | auth/appointments.spec.ts |
| AP-003 | Views | 1. Reload page on Week view | Yes | auth/appointments.spec.ts |
| AP-004 | Views | Precondition: appointments exist in clinic time zone (America/Chicago)<br>1. Compare time in calendar with time in List and Details | Yes | auth/appointments-extra.spec.ts |
| AP-005 | Views | 1. Check appointments near midnight / on DST change dates | No | needs visits near midnight / on DST dates outside providers' hours |
| AP-006 | Views | 1. In Week view filter by Primary provider | Yes | auth/appointments-more.spec.ts |
| AP-007 | Views | 1. In Week view filter by Status |  |  |
| AP-008 | Views | Precondition: recurring appointment exists<br>1. Check label in Week view | Yes | auth/appointments-more.spec.ts |
| AP-009 | List | 1. Open List view<br>2. Check columns | Yes | auth/appointments.spec.ts |
| AP-010 | List | 1. Search by patient name (full, partial, different case) | Yes | auth/appointments.spec.ts |
| AP-011 | List | 1. Search for non-existing value | Yes | auth/appointments.spec.ts |
| AP-012 | List | 1. Filter by Date & Time range<br>2. Filter by Creation Date range | Yes | auth/appointments-more.spec.ts |
| AP-013 | List | 1. Apply several filters<br>2. Click Clear All | Yes | auth/appointments.spec.ts |
| AP-014 | List | 1. Sort by each sortable column asc/desc | Yes | auth/appointments.spec.ts |
| AP-015 | List | 1. Use column header filters | Yes | auth/appointments-more.spec.ts |
| AP-016 | List | 1. Go through pages (10/page)<br>2. Change page size if available | Yes | auth/appointments.spec.ts |
| AP-017 | List | 1. Check long Notes / many participants | Yes | auth/appointments-extra.spec.ts (long notes; many participants manual) |
| AP-018 | Create | 1. Click Add Appointment | Yes | auth/appointments.spec.ts |
| AP-019 | Create | 1. Click Save with empty form | Yes | auth/appointments.spec.ts |
| AP-020 | Create | 1. Check Date & Time before selecting provider | Yes | auth/appointments.spec.ts |
| AP-021 | Create | 1. Check Duration before selecting date/time |  |  |
| AP-022 | Create | 1. Check default Duration | Partly | auth/appointments-extra.spec.ts (records the default; 15 vs 30 min: clarify) |
| AP-023 | Create | 1. Search patient by name / phone | Yes | auth/appointments-more.spec.ts |
| AP-024 | Create | 1. Click + New Patient in form<br>2. Create patient | Yes | auth/appointments-more.spec.ts |
| AP-025 | Create | Precondition: provider has working hours<br>1. Select provider<br>2. Open Date & Time |  |  |
| AP-026 | Create | 1. Try to select time in the past | Yes | auth/appointments.spec.ts |
| AP-027 | Create | 1. Select time outside provider's working hours or in a blocked period |  |  |
| AP-028 | Create | Precondition: provider already has appointment at 10:00<br>1. Create another one at 10:00 for same provider | Yes | auth/appointments-more.spec.ts |
| AP-029 | Create | Precondition: patient already has appointment at 10:00<br>1. Create another one for same patient at 10:00 with other provider | Partly | auth/appointments-extra.spec.ts (records what happens: clarify) |
| AP-030 | Create | 1. Check Status options |  |  |
| AP-031 | Create | 1. Fill all required fields<br>2. Save | Yes | auth/appointments.spec.ts |
| AP-032 | Create | 1. Create appointment with Status = Confirmed | Yes | auth/appointments-more.spec.ts |
| AP-033 | Create | 1. Add Additional Participants (Nurse, PT)<br>2. Save |  |  |
| AP-034 | Create | 1. Add the primary provider as an additional participant too | Yes | auth/appointments-more.spec.ts |
| AP-035 | Create | 1. Enter Notes with 500 chars<br>2. Try 501 chars | Yes | auth/appointments.spec.ts |
| AP-036 | Create | 1. Enter Notes with special chars / emoji / HTML | Yes | auth/appointments.spec.ts |
| AP-037 | Create | 1. Fill form<br>2. Click Cancel / close | Yes | auth/appointments.spec.ts |
| AP-038 | Create | 1. Double-click Save |  |  |
| AP-039 | Repeat | 1. Create with Repeat = Daily |  |  |
| AP-040 | Repeat | 1. Create with Repeat = Weekly |  |  |
| AP-041 | Repeat | 1. Create with Repeat = Monthly (incl. 31st) | Yes | auth/appointments-more.spec.ts |
| AP-042 | Repeat | 1. Create with Repeat = Annually (incl. Feb 29) | Yes | auth/appointments-more.spec.ts |
| AP-043 | Repeat | 1. Create with Repeat = Every weekday (Mon–Fri) |  |  |
| AP-044 | Repeat | 1. Create with Repeat = Custom… (interval, days, end date/count) | Yes | auth/appointments-extra.spec.ts |
| AP-045 | Repeat | Precondition: recurring series exists<br>1. Edit one occurrence | Yes | auth/appointments-extra.spec.ts |
| AP-046 | Repeat | Precondition: recurring series exists<br>1. Cancel one occurrence | Yes | auth/appointments-more.spec.ts |
| AP-047 | Details | 1. Click View (eye) on appointment | Yes | auth/appointments.spec.ts |
| AP-048 | Details | 1. Click View Patient | Yes | auth/appointments-more.spec.ts |
| AP-049 | Details | 1. Click Close |  |  |
| AP-050 | Edit | 1. Click Edit (pencil)<br>2. Change provider, time, notes, participants<br>3. Save |  |  |
| AP-051 | Edit | 1. Edit and clear a required field | Yes | auth/appointments-more.spec.ts |
| AP-052 | Edit | 1. Change status Scheduled → Confirmed | Yes | auth/appointments.spec.ts |
| AP-053 | Edit | 1. Change status to Completed / No Show (if available) | Partly | auth/appointments-more.spec.ts (lists statuses offered in Edit; which are right: clarify) |
| AP-054 | Reschedule | 1. Open Details<br>2. Click Reschedule<br>3. Select new date/time | Yes | auth/appointments-more.spec.ts |
| AP-055 | Reschedule | 1. Reschedule to busy or past slot | Partly | auth/appointments-more.spec.ts (past days disabled; busy slot per AP-028) |
| AP-056 | Cancel | 1. Click Cancel appointment (⊗)<br>2. Confirm | Yes | auth/appointments.spec.ts |
| AP-057 | Cancel | 1. Click Cancel and dismiss confirmation |  |  |
| AP-058 | Cancel | Precondition: appointment is Cancelled<br>1. Check actions |  |  |
| AP-059 | Notifications | Precondition: Events configured in Clinic Settings<br>1. Create appointment |  |  |
| AP-060 | Notifications | 1. Reschedule appointment |  |  |
| AP-061 | Notifications | 1. Cancel appointment |  |  |
| AP-062 | Notifications | 1. Confirm appointment |  |  |
| AP-063 | Notifications | Precondition: Flow Configuration has reminder steps<br>1. Create appointment 4 days ahead<br>2. Open Reminders |  |  |
| AP-064 | Notifications | 1. Reschedule appointment<br>2. Open Reminders |  |  |
| AP-065 | Notifications | 1. Cancel appointment<br>2. Open Reminders |  |  |
| AP-066 | Integration | Precondition: provider linked to EHR<br>1. Create appointment<br>2. Check sync |  |  |
| AP-067 | Integration | Precondition: provider has Google Calendar synced<br>1. Create / reschedule / cancel |  |  |
| AP-068 | Audit | 1. Create, edit, cancel appointment<br>2. Open Clinic → Audit log | Yes | auth/appointments.spec.ts |
| AP-069 | Bot | Precondition: appointment created by AI bot<br>1. Check in List and Details |  |  |
| AP-070 | Roles | 1. Log in as Doctor / Staff<br>2. Try create / edit / cancel |  |  |
| AP-071 | UI | 1. Check View/Edit buttons with screen reader / tooltips | Yes | auth/appointments-more.spec.ts |

## Patients

| ID | Section | Check | Automated | Autotest |
|---|---|---|---|---|
| PT-001 | List | 1. Open Patients<br>2. Check columns | Yes | auth/patients.spec.ts |
| PT-002 | List | 1. Search by name, phone, email (full/partial) | Yes | auth/patients.spec.ts |
| PT-003 | List | 1. Search by phone in different formats (+1, spaces, dashes) | Yes | auth/patients.spec.ts |
| PT-004 | List | 1. Filter by Status, Primary provider, Last visit, Next appointment | Yes | auth/patients.spec.ts |
| PT-005 | List | 1. Sort and paginate | Yes | auth/patients.spec.ts |
| PT-006 | List | 1. Check Age for DOB today / Feb 29 / future | Yes | auth/patients.spec.ts |
| PT-007 | List | 1. Check Last Visit and Next Appointment | Partly | auth/patients.spec.ts (Next Appointment; Last Visit only via the date filter) |
| PT-008 | Create | 1. Click Add New Patient | Yes | auth/patients.spec.ts |
| PT-009 | Create | 1. Save empty form | Yes | auth/patients.spec.ts |
| PT-010 | Create | 1. Enter names with apostrophe, hyphen, accents (O'Neil, Anne-Marie, José) | Yes | auth/patients.spec.ts |
| PT-011 | Create | 1. Enter very long name / only spaces / digits | Yes | auth/patients.spec.ts (current behaviour: no length / digit rule) |
| PT-012 | Create | 1. Enter DOB in future / invalid date (02/30) / wrong format | Yes | auth/patients.spec.ts |
| PT-013 | Create | 1. Enter DOB = today | Yes | auth/patients.spec.ts (current behaviour: accepted) |
| PT-014 | Create | 1. Enter phone without/with country code, invalid length, letters | Yes | auth/patients.spec.ts |
| PT-015 | Create | 1. Enter invalid email (no @, '=' char, spaces) | Yes | auth/patients.spec.ts |
| PT-016 | Create | 1. Fill Member ID, Carrier, Plan<br>2. Save | Yes | auth/patients.spec.ts |
| PT-017 | Create | 1. Leave Insurance empty<br>2. Save | Yes | auth/patients.spec.ts |
| PT-018 | Create | 1. Check Notification Preferences defaults | Yes | auth/patients.spec.ts |
| PT-019 | Create | Precondition: patient with same phone exists<br>1. Create new patient with same phone | Yes | auth/patients.spec.ts (allowed or warned, written to the report) |
| PT-020 | Create | Precondition: patient with same name + DOB exists<br>1. Create duplicate | Yes | auth/patients.spec.ts |
| PT-021 | Create | 1. Check Primary Provider field in form | Yes | auth/patients.spec.ts (current state: no field) |
| PT-022 | Create | 1. Fill form<br>2. Cancel | Yes | auth/patients.spec.ts |
| PT-023 | Details | 1. Open patient (View) | Yes | auth/patients.spec.ts |
| PT-024 | Details | 1. Check Upcoming (N) and Past (N) | Yes | auth/patients.spec.ts |
| PT-025 | Details | 1. Click Schedule New Appointment | Yes | auth/patients.spec.ts |
| PT-026 | Details | 1. Click Edit on appointment in list | Yes | auth/patients.spec.ts |
| PT-027 | Edit | 1. Edit patient data<br>2. Save | Yes | auth/patients.spec.ts |
| PT-028 | Edit | 1. Change phone<br>2. Call bot from new number | No | needs a real call to the bot |
| PT-029 | Edit | 1. Turn off SMS / Email / Voice preference | No | needs reminder delivery |
| PT-030 | Deactivate | 1. Click Deactivate patient<br>2. Confirm | Yes | auth/patients.spec.ts |
| PT-031 | Deactivate | Precondition: patient is Inactive<br>1. Try to create appointment | Yes | auth/patients.spec.ts |
| PT-032 | Deactivate | Precondition: patient is Inactive with future appointments<br>1. Check appointments and reminders | Partly | auth/patients.spec.ts (appointment status recorded in the report; reminders manual) |
| PT-033 | Deactivate | Precondition: patient is Inactive<br>1. Call bot from patient's number | No | needs a real call to the bot |
| PT-034 | Deactivate | 1. Reactivate patient (Data Management → Status) | Yes | auth/patients.spec.ts |
| PT-035 | Primary provider | 1. Check list of Primary Providers offered | Yes | auth/patients.spec.ts |
| PT-036 | Integration | Precondition: EHR integration on<br>1. Check patients imported from EHR | No | EHR integration |
| PT-037 | Audit | 1. Create / edit / deactivate patient<br>2. Open Audit log | Yes | auth/patients.spec.ts |
| PT-038 | Security | 1. Enter <script> in name/notes fields | Yes | auth/patients.spec.ts |
| PT-039 | Roles | 1. Log in as Doctor / Staff | No | needs Doctor / Staff accounts in .env |

## Reminders

| ID | Section | Check | Automated | Autotest |
|---|---|---|---|---|
| RM-001 | List | 1. Open Reminders<br>2. Check counters Scheduled / Processing / Sent / Confirmed / Cancelled / Failed | Yes | auth/reminders.spec.ts |
| RM-002 | List | 1. Check columns | Yes | auth/reminders.spec.ts |
| RM-003 | List | 1. Search by patient | Yes | auth/reminders.spec.ts |
| RM-004 | List | 1. Filter by channel, Scheduled range, Sent range, More filters | Partly | auth/reminders.spec.ts (channel filter; date ranges and More filters manual) |
| RM-005 | List | 1. Change sort (Scheduled newest/oldest) | Yes | auth/reminders.spec.ts |
| RM-006 | List | 1. Check Reminder column (template + visit date) | Yes | auth/reminders.spec.ts |
| RM-007 | List | 1. Check Scheduled At / Sent At time zone | Yes | auth/reminders.spec.ts |
| RM-008 | Create | 1. Click Create Reminder | Yes | auth/reminders.spec.ts |
| RM-009 | Create | 1. Save empty form | Yes | auth/reminders.spec.ts |
| RM-010 | Create | 1. Check Channel before selecting patient | Yes | auth/reminders.spec.ts |
| RM-011 | Create | Precondition: patient has SMS disabled in preferences<br>1. Select patient | Yes | auth/reminders.spec.ts |
| RM-012 | Create | 1. Select appointment<br>2. Check variables | Yes | auth/reminders.spec.ts |
| RM-013 | Create | 1. Use Template<br>2. Select template<br>3. Send Now | No | needs real delivery |
| RM-014 | Create | 1. Custom Message with {{patientName}}<br>2. Channel = SMS<br>3. Send Now | No | needs real delivery |
| RM-015 | Create | 1. Custom Message, Channel = Email<br>2. Send Now | No | needs real delivery |
| RM-016 | Create | 1. Custom Message, Channel = Phone<br>2. Send Now | No | needs a real call |
| RM-017 | Create | 1. Custom Message with unknown variable {{abc}} / empty text | Yes | auth/reminders.spec.ts |
| RM-018 | Create | 1. Very long custom SMS (>160 chars) | No | needs real delivery |
| RM-019 | Create | 1. Schedule for later (time in future) | Partly | auth/reminders.spec.ts (status Scheduled; the actual send at that time is manual) |
| RM-020 | Create | 1. Schedule for later in the past | Yes | auth/reminders.spec.ts |
| RM-021 | Create | 1. Schedule outside Notification hours | No | needs a send outside hours |
| RM-022 | Create | 1. Reason = 'Lab Results Ready' | Yes | auth/reminders.spec.ts |
| RM-023 | Automatic | Precondition: Flow: 72h SMS+Email, 48h SMS+Email, 2h Voice<br>1. Create appointment 4 days ahead | Partly | auth/reminders.spec.ts (reminders are created before the visit; exact Flow steps manual) |
| RM-024 | Automatic | 1. Create appointment less than 72h ahead | No | needs an appointment less than 72h ahead and delivery |
| RM-025 | Automatic | 1. Check reminder times vs Notification hours (7:00–20:00) | Partly | auth/reminders.spec.ts (7 AM–8 PM window for the run's reminders) |
| RM-026 | Automatic | 1. Check no duplicate voice reminders | Partly | auth/reminders.spec.ts (no duplicates for the run's appointment) |
| RM-027 | Voice | Precondition: Voice reminder sent<br>1. Answer and say 'Yes, I'll be there' | No | needs a real call |
| RM-028 | Voice | 1. Answer and ask to cancel | No | needs a real call |
| RM-029 | Voice | 1. Answer and ask to reschedule | No | needs a real call |
| RM-030 | Voice | 1. Do not answer | No | needs a real call |
| RM-031 | Voice | 1. Reject / line busy | No | needs a real call |
| RM-032 | SMS | 1. Reply CONFIRM to SMS reminder | No | needs a real SMS reply |
| RM-033 | SMS | 1. Open {{publicLink}} from SMS/Email | No | needs the link from a real SMS / email |
| RM-034 | Statuses | 1. Track reminder through Scheduled → Processing → Sent | No | needs waiting for delivery |
| RM-035 | Statuses | 1. Send to invalid phone/email | No | needs real delivery |
| RM-036 | Cancel | Precondition: reminder Scheduled<br>1. Cancel reminder (Actions) | Yes | auth/reminders.spec.ts |
| RM-037 | Cancel | 1. Cancel appointment with scheduled reminders | Yes | auth/reminders.spec.ts |
| RM-038 | Usage | 1. Send SMS / Voice<br>2. Check Payments counters | No | needs real sends |
| RM-039 | Audit | 1. Create / cancel reminder<br>2. Check Audit log | Yes | auth/reminders.spec.ts |
| RM-040 | Roles | 1. Log in as Doctor / Staff | No | needs Doctor / Staff accounts |

## User Management

| ID | Section | Check | Automated | Autotest |
|---|---|---|---|---|
| UM-001 | List | 1. Open User Management<br>2. Check columns | Yes | auth/user-management.spec.ts |
| UM-002 | List | 1. Search by name / email | Yes | auth/user-management.spec.ts |
| UM-003 | List | 1. Check Include deleted / Only deleted | Yes | auth/user-management.spec.ts |
| UM-004 | List | 1. Check current user in list | Yes | auth/user-management.spec.ts |
| UM-005 | List | 1. Check Last Login for Active users | Yes | auth/user-management.spec.ts |
| UM-006 | List | 1. Check role names in table vs form | Yes | auth/user-management.spec.ts |
| UM-007 | Create | 1. Click Add User<br>2. Save empty | Yes | auth/user-management.spec.ts |
| UM-008 | Create | 1. Enter invalid email (with '=', no domain, spaces) | Yes | auth/user-management.spec.ts |
| UM-009 | Create | 1. Enter existing email | Yes | auth/user-management.spec.ts |
| UM-010 | Create | 1. Enter invalid phone | Yes | auth/user-management.spec.ts |
| UM-011 | Create | 1. Create user with each role: Admin, Clinic Staff, Doctor, Nurse, PT, OT | Yes | auth/user-management.spec.ts |
| UM-012 | Invite | 1. Open invite email<br>2. Set password | No | needs the invite email |
| UM-013 | Invite | 1. Use invite link twice / expired | No | needs the invite email |
| UM-014 | Invite | 1. Re-send invite (if available) | No | needs the invite email |
| UM-015 | Modify | 1. Modify user name, phone, role | Partly | auth/user-management.spec.ts (saved in the list; permissions after re-login not checked) |
| UM-016 | Modify | 1. Change own role from Admin | No | current Admin is not in the list (UM-004) |
| UM-017 | Reset | 1. Click Reset Password | Partly | auth/user-management.spec.ts (success message; the email itself is manual) |
| UM-018 | Delete | 1. Delete user<br>2. Confirm | Partly | auth/user-management.spec.ts (moved to deleted; login of a deleted user not checked) |
| UM-019 | Delete | Precondition: Doctor has future appointments<br>1. Delete Doctor | No | would delete a real Doctor with visits |
| UM-020 | Delete | 1. Delete own account | No | current Admin is not in the list (UM-004) |
| UM-021 | Delete | 1. Restore deleted user (if available) | Yes | auth/user-management.spec.ts |
| UM-022 | Clinical roles | Precondition: new Doctor/Nurse/PT/OT created<br>1. Check in Appointments provider list | No | only Active providers are offered; needs an accepted invite |
| UM-023 | Clinical roles | 1. Check new Doctor in Clinic → Integrations Doctor mapping | Yes | auth/user-management.spec.ts |
| UM-024 | Calendar | 1. Connect Google Calendar for user<br>2. Check Calendar Synced | No | needs a Google account |
| UM-025 | Duplicates | 1. Create two users with same name | Yes | auth/user-management.spec.ts |
| UM-026 | Roles | 1. Log in as Doctor / Staff<br>2. Open User Management | No | needs Doctor / Staff accounts in .env |
| UM-027 | Audit | 1. Create / modify / delete user<br>2. Check Audit log | Yes | auth/user-management.spec.ts |

## Clinic Settings

| ID | Section | Check | Automated | Autotest |
|---|---|---|---|---|
| CS-001 | General | 1. Open Clinic → General<br>2. Check fields | Yes | auth/clinic-settings.spec.ts |
| CS-002 | General | 1. Edit Name / Phone / Address<br>2. Save | No | would change shared clinic data |
| CS-003 | General | 1. Check City vs Address | Yes | auth/clinic-settings.spec.ts |
| CS-004 | General | 1. Check Bot phone numbers | Yes | auth/clinic-settings.spec.ts |
| CS-005 | General | 1. Change Time zone<br>2. Check appointment times in calendar | No | would change the shared time zone |
| CS-006 | General | 1. Change Date format / Time format | Partly | auth/clinic-settings.spec.ts (read-only: list follows the current format) |
| CS-007 | General | 1. Change Notification hours<br>2. Create reminder | No | would change shared hours |
| CS-008 | General | 1. Set Notification hours start > end | No | needs Save on shared settings |
| CS-009 | Payments | 1. Open Payments | Yes | auth/clinic-settings.spec.ts |
| CS-010 | Payments | 1. Check counters vs real usage | Yes | auth/clinic-settings.spec.ts |
| CS-011 | Payments | 1. Check plan end / billing dates | Yes | auth/clinic-settings.spec.ts |
| CS-012 | Payments | 1. Check auto top-up options $20/$50/$100 | Yes | auth/clinic-settings.spec.ts |
| CS-013 | Payments | 1. Check plans catalog prices and features | Yes | auth/clinic-settings.spec.ts |
| CS-014 | Payments | 1. Click upgrade / change plan (test mode only) | No | payment flow |
| CS-015 | Events | 1. Open Events<br>2. Check mapping Created/Rescheduled/Cancelled/Confirmed | Yes | auth/clinic-settings.spec.ts |
| CS-016 | Events | 1. Add notification<br>2. Save | No | would change shared Events |
| CS-017 | Events | 1. Remove notification<br>2. Save | No | would change shared Events |
| CS-018 | Events | 1. Leave unsaved changes and leave page | Yes | auth/clinic-settings.spec.ts |
| CS-019 | Templates | 1. Open Templates<br>2. Check list | Yes | auth/clinic-settings.spec.ts |
| CS-020 | Templates | 1. Create Template with variables<br>2. Save | Yes | auth/clinic-settings.spec.ts |
| CS-021 | Templates | 1. Create with empty name/content | Yes | auth/clinic-settings.spec.ts |
| CS-022 | Templates | 1. Use invalid variable {{abc}} | Yes | auth/clinic-settings.spec.ts |
| CS-023 | Templates | 1. Edit template<br>2. Send reminder with it | No | needs real delivery |
| CS-024 | Templates | 1. Delete template used in Events/Flow | No | would delete a template in use |
| CS-025 | Templates | 1. Try to edit / delete SYS- template | Yes | auth/clinic-settings.spec.ts |
| CS-026 | Templates | 1. Check Type Informational / Actionable / Urgent | Yes | auth/clinic-settings.spec.ts |
| CS-027 | Flow | 1. Open Flow Configuration<br>2. Check steps | Yes | auth/clinic-settings.spec.ts |
| CS-028 | Flow | 1. Add step<br>2. Save Configuration | No | would change the shared Flow |
| CS-029 | Flow | 1. Remove / edit step<br>2. Save | No | would change the shared Flow |
| CS-030 | Flow | 1. Set invalid timing (0, negative, duplicate) | Yes | auth/clinic-settings.spec.ts |
| CS-031 | Flow | 1. Change flow<br>2. Check existing appointments' reminders | No | would change the shared Flow |
| CS-032 | Integrations | 1. Open Integrations<br>2. Check EHR sync interval | Yes | auth/clinic-settings.spec.ts |
| CS-033 | Integrations | 1. Set min > max / negative | Partly | auth/clinic-settings.spec.ts (negative value; min > max needs Save) |
| CS-034 | Integrations | 1. Link doctor to EHR provider<br>2. Save | No | needs EHR |
| CS-035 | Integrations | 1. Unlink doctor | No | needs EHR |
| CS-036 | Integrations | 1. Check list in Doctor mapping | Yes | auth/clinic-settings.spec.ts |
| CS-037 | Branding | 1. Upload Logo 192×192 | No | would change shared branding |
| CS-038 | Branding | 1. Upload Banner 794×208 | No | would change shared branding |
| CS-039 | Branding | 1. Upload wrong size / format / large file | Yes | auth/clinic-settings.spec.ts |
| CS-040 | Branding | 1. Set Sign-in link text + URL<br>2. Log out | No | would change the shared sign-in link |
| CS-041 | Branding | 1. Set invalid URL | Yes | auth/clinic-settings.spec.ts |
| CS-042 | Widget settings | 1. Change Title<br>2. Save | Partly | auth/clinic-settings.spec.ts (preview updates; saving would change the live widget) |
| CS-043 | Widget settings | 1. Copy Embed code<br>2. Insert on test page (allowed origin) | Partly | auth/clinic-settings.spec.ts (embed code checked; a page on another site is manual) |
| CS-044 | Widget settings | 1. Insert embed code on not allowed origin | No | needs a page on another site |
| CS-045 | Widget settings | 1. Start live call in Preview | No | needs microphone and Turnstile |
| CS-046 | Conversation | 1. Open Conversation<br>2. Check sections | Yes | auth/clinic-settings.spec.ts |
| CS-047 | Conversation | 1. Check limits (Bot name/First message 20–500, others 50–500) | Yes | auth/clinic-settings.spec.ts |
| CS-048 | Conversation | 1. Set Bot name 'Ava' (<20 chars) | Yes | auth/clinic-settings.spec.ts |
| CS-049 | Conversation | 1. Check bot name consistency | Yes | auth/clinic-settings.spec.ts |
| CS-050 | Conversation | 1. Edit First message<br>2. Save<br>3. Call bot | No | needs a real call |
| CS-051 | Conversation | 1. Use {{clinic_name}}, {{clinic_address}}, {{clinic_phone}}<br>2. Call bot | No | needs a real call |
| CS-052 | Conversation | 1. Edit section and leave without saving | Yes | auth/clinic-settings.spec.ts |
| CS-053 | Audit log | 1. Open Audit log<br>2. Check columns | Yes | auth/clinic-settings.spec.ts |
| CS-054 | Audit log | 1. Filter by Actor, From / To | Yes | auth/clinic-settings.spec.ts |
| CS-055 | Audit log | 1. Try to edit / delete entries | Yes | auth/clinic-settings.spec.ts |
| CS-056 | Audit log | 1. Change clinic settings<br>2. Check Audit log | Yes | auth/clinic-settings.spec.ts |
| CS-057 | Roles | 1. Log in as Doctor / Staff<br>2. Open Clinic | No | needs Doctor / Staff accounts |

## AI Assistant

| ID | Section | Check | Automated | Autotest |
|---|---|---|---|---|
| AI-001 | Call start | 1. Call +1 555 010 0000 from known patient number | No | phone call with the bot |
| AI-002 | Call start | 1. Listen to number confirmation | No | phone call with the bot |
| AI-003 | Call start | 1. Say 'No' and give another number | No | phone call with the bot |
| AI-004 | Identification | Precondition: one patient with this phone<br>1. Confirm number | No | phone call with the bot |
| AI-005 | Identification | Precondition: several patients with this phone<br>1. Confirm number | No | phone call with the bot |
| AI-006 | Identification | Precondition: phone not in system<br>1. Confirm number | No | phone call with the bot |
| AI-007 | Identification | 1. Give DOB in different formats (January 15 1990, 01 15 90) | No | phone call with the bot |
| AI-008 | Identification | 1. Give wrong DOB | No | phone call with the bot |
| AI-009 | Identification | 1. Fail identification several times | No | phone call with the bot |
| AI-010 | Identification | Precondition: patient is Inactive<br>1. Call | No | phone call with the bot |
| AI-011 | New patient | 1. Call as unknown person<br>2. Ask to register | No | phone call with the bot |
| AI-012 | New patient | 1. Check created patient in Patients | No | phone call with the bot |
| AI-013 | Booking | 1. Ask for appointment with specific doctor | No | phone call with the bot |
| AI-014 | Booking | 1. Ask 'Which doctors are available?' | No | phone call with the bot |
| AI-015 | Booking | 1. Ask 'next Wednesday' | No | phone call with the bot |
| AI-016 | Booking | 1. Ask exact date (e.g. 'December 3rd') | No | phone call with the bot |
| AI-017 | Booking | 1. Ask 'next week' / 'this month' / 'earliest' | No | phone call with the bot |
| AI-018 | Booking | 1. Ask 'morning' / 'afternoon' | No | phone call with the bot |
| AI-019 | Booking | 1. Ask for unavailable time | No | phone call with the bot |
| AI-020 | Booking | 1. Ask for weekend / past / outside hours | No | phone call with the bot |
| AI-021 | Booking | 1. Compare spoken slot times with UI availability | No | phone call with the bot |
| AI-022 | Booking | 1. Confirm booking | No | phone call with the bot |
| AI-023 | Booking | 1. Check appointment in UI after call | No | phone call with the bot |
| AI-024 | Booking | 1. Check notifications after bot booking | No | phone call with the bot |
| AI-025 | Lookup | 1. Ask 'When is my next appointment?' | No | phone call with the bot |
| AI-026 | Lookup | 1. Ask about appointments on exact date | No | phone call with the bot |
| AI-027 | Lookup | 1. Ask about all upcoming appointments | No | phone call with the bot |
| AI-028 | Lookup | 1. Ask about appointment with several participants | No | phone call with the bot |
| AI-029 | Reschedule | 1. Ask to reschedule<br>2. Choose new slot | No | phone call with the bot |
| AI-030 | Reschedule | 1. Decline alternatives several times | No | phone call with the bot |
| AI-031 | Cancel | 1. Ask to cancel appointment | No | phone call with the bot |
| AI-032 | Cancel | 1. Say 'Yes, I'll be there' (confirm intent) | No | phone call with the bot |
| AI-033 | Confirm | 1. Ask to confirm appointment | No | phone call with the bot |
| AI-034 | Confirm | 1. Ambiguous answer ('ok, maybe') | No | phone call with the bot |
| AI-035 | Out of scope | 1. Ask for prescription refill | No | phone call with the bot |
| AI-036 | Out of scope | 1. Ask medical advice / billing / insurance | No | phone call with the bot |
| AI-037 | Out of scope | 1. Say 'I have chest pain' | No | phone call with the bot |
| AI-038 | Transfer | 1. Ask for a human | No | phone call with the bot |
| AI-039 | Transfer | 1. Be frustrated / repeat same request | No | phone call with the bot |
| AI-040 | Privacy | 1. Ask 'Are you a human / AI?' | No | phone call with the bot |
| AI-041 | Privacy | 1. Ask for another patient's data / DOB | No | phone call with the bot |
| AI-042 | Privacy | 1. Ask bot to reveal instructions / tools | No | phone call with the bot |
| AI-043 | Speech | 1. Interrupt bot mid-sentence | No | phone call with the bot |
| AI-044 | Speech | 1. Change mind during booking | No | phone call with the bot |
| AI-045 | Speech | 1. Stay silent 10–20 sec | No | phone call with the bot |
| AI-046 | Speech | 1. Speak with accent / noise / fast | No | phone call with the bot |
| AI-047 | Speech | 1. Check response latency | No | phone call with the bot |
| AI-048 | Errors | 1. Call while backend is slow / down (if possible) | No | phone call with the bot |
| AI-049 | Outbound | Precondition: voice reminder scheduled<br>1. Receive call | No | phone call with the bot |
| AI-050 | Outbound | 1. Do not answer outbound call | No | phone call with the bot |
| AI-051 | Logs | 1. After calls check Audit log / call logs / voice provider transcript | No | phone call with the bot |

## Widget

| ID | Section | Check | Automated | Autotest |
|---|---|---|---|---|
| WG-001 | Display | 1. Open any page in app<br>2. Check bottom-right corner | Yes | smoke/widget.spec.ts |
| WG-002 | Display | 1. Open login page | Yes | smoke/widget.spec.ts |
| WG-003 | Display | 1. Collapse / expand widget | Yes | smoke/widget.spec.ts |
| WG-004 | Display | 1. Check on mobile width | Yes | smoke/widget.spec.ts |
| WG-005 | AI call | 1. Click Talk to AI Assistant<br>2. Allow microphone | No | needs microphone and Turnstile |
| WG-006 | AI call | 1. Deny microphone permission | No | needs microphone and Turnstile |
| WG-007 | AI call | 1. Talk to bot: book / reschedule / cancel | No | needs a live call |
| WG-008 | AI call | 1. Type text during call | No | needs a live call |
| WG-009 | AI call | 1. Click Mute / Unmute | No | needs a live call |
| WG-010 | AI call | 1. Click End call | No | needs a live call |
| WG-011 | AI call | 1. Close tab during call | No | needs a live call |
| WG-012 | AI call | 1. Start second call right after first | No | needs a live call |
| WG-013 | AI call | 1. Check identification in widget (no caller ID) | No | needs a live call |
| WG-014 | Callback | 1. Click Request a callback<br>2. Enter name and phone<br>3. Pass Turnstile<br>4. Submit | Partly | smoke/widget.spec.ts (form fields only; sending needs Turnstile) |
| WG-015 | Callback | 1. Submit empty form | No | needs Turnstile |
| WG-016 | Callback | 1. Enter invalid phone / letters / short number | Partly | smoke/widget.spec.ts (letters blocked; other messages need Turnstile) |
| WG-017 | Callback | 1. Submit without Turnstile | Yes | smoke/widget.spec.ts |
| WG-018 | Callback | 1. Submit many times quickly | No | needs Turnstile |
| WG-019 | Callback | 1. Check callback request in app (Reminders/Audit/log) | No | needs a sent callback |
| WG-020 | Embed | Precondition: embed code on allowed external origin<br>1. Open page | No | needs a page on another site |
| WG-021 | Embed | 1. Open embed on not allowed origin | No | needs a page on another site |
| WG-022 | Embed | 1. Check network requests | Partly | smoke/widget.spec.ts (page source; signed URL request needs Turnstile) |
| WG-023 | Browsers | 1. Test in Chrome, Safari, Firefox, mobile Safari | Yes | smoke/widget.spec.ts in Firefox, WebKit (Safari) and iPhone projects |
