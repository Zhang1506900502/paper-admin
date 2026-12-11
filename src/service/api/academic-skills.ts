import { request } from '../request';

export interface AcademicSkill {
  name: string;
  description: string;
  content: string;
  disciplines: string[];
  methods: string[];
  paper_types: string[];
  enabled: boolean;
  requires_data: boolean;
  priority: number;
}
export interface AcademicSkillCatalog {
  skills: AcademicSkill[];
  version: number;
}
export function fetchAcademicSkills() {
  return request<AcademicSkillCatalog>({ url: '/api/admin/v1/academic-skills/' });
}
export function publishAcademicSkills(state: AcademicSkillCatalog, reason: string) {
  return request<AcademicSkillCatalog>({
    url: '/api/admin/v1/academic-skills/',
    method: 'put',
    data: { ...state, reason }
  });
}
