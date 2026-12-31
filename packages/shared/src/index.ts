// The front door of this part. What is not exported here is nobody else's to use.
export { COMPANIES_PATH, COMPANY_ADDRESS, GREETING_PATH, isCompanyAnswer, isGreetingAnswer, type CompanyAnswer, type GreetingAnswer } from './answers.ts';
export {
  alarmKinds, FAULT_HEADER, faultKinds, faultNumber, FAULTS_PATH, HEALTH_PATH, HEALTH_RECORDS_PATH, isAlarmKind, isFaultKind, isFaultNumber, isWatchAnswer,
  readToldFaults, screenPlace, serverPlaces, TOLD, WATCH_PATH,
  type AlarmKind, type FaultArea, type FaultKind, type FaultNote, type HealthAnswer, type ListedFault, type PartState, type ToldFault, type WatchAnswer,
} from './faults.ts';
export { language, languages, wording, type Language, type Wording } from './wording.ts';
