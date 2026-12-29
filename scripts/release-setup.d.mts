export interface CertificateSubject {
  commonName: string
  teamId: string
}

export declare function identityFromSubject(subject: CertificateSubject): string
export declare function parseProvisioningProfile(xml: string): {
  teamIds: string[]
  certificates: string[]
}
