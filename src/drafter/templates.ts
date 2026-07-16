export interface ResponseTemplate {
  name: string;
  tone: "Technical" | "Public" | "Legal";
  promptGuidance: string;
  boilerplate: string;
}

export const DRAFT_TEMPLATES: Record<"Technical" | "Public" | "Legal", ResponseTemplate> = {
  Technical: {
    name: "Engineering & SRE Post-Mortem / Status Update",
    tone: "Technical",
    promptGuidance: "Focus on precision, system metrics, failure domains, root cause status, and active mitigations. Avoid vague promises. Use technical language suitable for engineers, status pages, and sysadmins.",
    boilerplate: `🚨 TECHNICAL ALERT: [INCIDENT_NAME] Status Update
- Core System Status: Degradation identified
- Failure Domain: [CLASSIFICATION]
- Symptoms: [SUMMARY]
- Mitigations: Traffic failover initiated, database pooling increased.
- Next Update: In 30 minutes.`
  },
  Public: {
    name: "Public PR & Social Media Statement",
    tone: "Public",
    promptGuidance: "Focus on empathy, clarity, reassuring customers, apologizing for the inconvenience, and indicating that the team is working diligently. Keep sentences clear and avoid overly technical jargon.",
    boilerplate: `We are currently experiencing a service disruption affecting [INCIDENT_NAME]. Our teams are actively investigating the situation to restore full service as quickly as possible. We sincerely apologize for the inconvenience and will share updates here as they become available. Thank you for your patience.`
  },
  Legal: {
    name: "Legal Council & Regulatory Compliance Disclosure",
    tone: "Legal",
    promptGuidance: "Focus on confidentiality, liability control, risk minimization, and formal compliance disclosure directives. Avoid admitting fault or liability. Mention ongoing assessments.",
    boilerplate: `CONFIDENTIAL LEGAL NOTICE / DISCLOSURE DIRECTIVE
Re: Assessment of potential material risk concerning [INCIDENT_NAME].
We are currently evaluating an operational event. Information regarding this matter is privileged and subject to ongoing investigation by legal counsel. All personnel are directed to refrain from public comment or direct communications regarding the event until further notice.`
  }
};
