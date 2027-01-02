// The front door of this part. What is not exported here is nobody else's to use.
export { COMPANIES_PATH, COMPANY_ADDRESS, GREETING_PATH, isCompanyAnswer, isGreetingAnswer, type CompanyAnswer, type GreetingAnswer } from './answers.ts';
export {
  EMAIL_LOGO, emailKinds, emailStates, isEmailAddress, isEmailKind, isTestEmailAnswer, isTrialEmailsAnswer, letters, TRIAL_EMAILS, TRIAL_EMAILS_ADDRESS, TRIAL_EMAILS_PATH,
  type EmailContent, type EmailKind, type EmailState, type KindOfEmail, type Letter, type TestEmailAnswer, type TrialEmail, type TrialEmailsAnswer,
} from './emails.ts';
export {
  alarmKinds, FAULT_HEADER, faultKinds, faultNumber, FAULTS_PATH, HEALTH_PATH, HEALTH_RECORDS_PATH, isAlarmKind, isFaultKind, isFaultNumber, isWatchAnswer,
  readToldFaults, screenPlace, serverPlaces, TOLD, WATCH_PATH,
  type AlarmKind, type FaultArea, type FaultKind, type FaultNote, type FrontDoors, type HealthAnswer, type ListedFault, type PartState, type ToldFault, type WatchAnswer,
} from './faults.ts';
export {
  aKeyOf, FIRST_KEEP, inAddress, isLogAnswer, isLogKeepAnswer, isLogKind, KEEP_WAITS, keepMonths, keepOf, lineOf, LOG_ADDRESS, LOG_KEEP_PATH, LOG_LINES, LOG_PATH, logKinds, NO_KEY, oneOf, searchOf,
  type Act, type KindOfAct, type LogAnswer, type LogFields, type LogKeep, type LogKeepAnswer, type LogKind, type LogLine, type LogNames, type LogPerson, type LogSearch,
} from './log.ts';
export {
  BELONGING_ADDRESS, BELONGING_PATH, belongingSentOf, companyParts, isBelongingAnswer, isPartAnswer, isPartKey, isPartsAnswer, newPartOf, PART_ADDRESSES, PART_PATHS, partChangeOf, PARTS_PATH, plainName, TEAM_LEVELS,
  type BelongingAnswer, type BelongingPerson, type BelongingSent, type CompanyPart, type ListedLegalCompany, type ListedPlace, type ListedTeam, type NewPart, type PartAnswer, type PartChange, type PartDone, type PartsAnswer, type PartsOfCompany,
} from './parts.ts';
export { clockIn, dayIn, isDayForm, isNumberForm, numberIn } from './forms.ts';
export { monthsInWords } from './months.ts';
export {
  askedWithInvitationOf, companyNameOf, companySettings, companySizes, COUNTRIES_PATH, FIRST_PERSON_PATH, firstPersonOf, INVITATION_DAYS, INVITATION_PATH, invitationKeyOf, invitationLink, invitationOf,
  invitedAddressOf, isChangedAnswer, isCountriesAnswer, isInvitationAnswer, isInvitedAnswer, isNextAnswer, isSettingsAnswer, isSetUpAnswer, NEXT_PATH, nextSentOf, nextThings, SET_UP_ADDRESS, SET_UP_PATH,
  SETTINGS_ADDRESS, SETTINGS_PATH, settingSentOf, setUpQuestions, setUpSentOf, TRIAL_INVITATION_PATH, YOUR_NAME_PATH, yourNameOf,
  type ChangedAnswer, type CompanySetting, type CompanySize, type CountriesAnswer, type Country, type InvitationAnswer, type InvitedAnswer, type Named, type NextAnswer, type NextThing, type SameName, type SettingsAnswer, type SettingSent,
  type SettingsOfCompany, type SetUpAnswer, type SetUpAnswers, type SetUpQuestion, type SetUpSent,
} from './set-up.ts';
export {
  ACCOUNT_ADDRESS, askedAddressOf, chosenCompanyOf, codeOf, COMPANY_HEADER, isAskedCodeAnswer, isDoneAnswer, isElsewhereAnswer, isTriedCodeAnswer, isWhoAnswer, PERSON_HEADER, plainAddress,
  SIGN_IN, SIGN_IN_CODE_PATH, SIGN_IN_COMPANY_PATH, SIGN_IN_PATH, SIGN_OUT_PATH, signOutOf, triedCodeOf,
  type AskedCodeAnswer, type DoneAnswer, type ElsewhereAnswer, type TriedCodeAnswer, type WhoAnswer,
} from './sign-in.ts';
export {
  isTrialAnswer, TRIAL_ADDRESS, TRIAL_DAY_PATH, TRIAL_DAYS, TRIAL_MARK, TRIAL_PATH, trialDayOf, VERSION_PATH,
  type TrialAnswer, type VersionAnswer,
} from './trial.ts';
export { language, languages, wording, type Language, type Wording } from './wording.ts';
