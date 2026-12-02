import type {UserTermRule} from './userTerminology';
import type {FileReviewResult, ReviewResult} from '../engine/reviewProject';
import type {ProjectSelection} from './reviewer-api';

export {};

declare global {
  interface Window {
    reviewer: {
      getUserTerminology(): Promise<UserTermRule[]>;
      setUserTerminology(rules: UserTermRule[]): Promise<UserTermRule[]>;
      getUserWords(): Promise<string[]>;
      setUserWords(words: string[]): Promise<string[]>;
      selectProject(): Promise<ProjectSelection | null>;
      selectDocsRoot(projectRoot: string): Promise<string | null>;
      reviewProject(projectRoot: string, docsRoot: string): Promise<ReviewResult>;
      reviewFile(projectRoot: string, docsRoot: string, relativePath: string): Promise<FileReviewResult>;
      reviewTextProject(projectRoot: string, docsRoot: string): Promise<ReviewResult>;
      reviewTextFile(projectRoot: string, docsRoot: string, relativePath: string): Promise<FileReviewResult>;
    };
  }
}
