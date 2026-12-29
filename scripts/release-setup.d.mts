export interface CertificateSubject {
  commonName: string
  teamId: string
}

export declare function identityFromSubject(subject: CertificateSubject): string
export declare function parseProvisioningProfile(json: Record<string, unknown>): {
  teamIds: string[]
  certificates: string[]
}
