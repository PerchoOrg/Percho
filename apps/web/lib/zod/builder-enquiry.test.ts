import { describe, expect, it } from 'vitest';
import { builderEnquirySchema, enquiryBody } from './builder-enquiry';

describe('builderEnquirySchema', () => {
  it('needs a name and an email', () => {
    expect(builderEnquirySchema.safeParse({ email: 'a@b.co' }).success).toBe(false);
    expect(builderEnquirySchema.safeParse({ name: 'Ann' }).success).toBe(false);
    expect(builderEnquirySchema.safeParse({ name: 'Ann', email: 'not an email' }).success).toBe(
      false,
    );
  });

  it('fills the optional fields with empty strings', () => {
    const f = builderEnquirySchema.parse({ name: ' Ann ', email: 'ann@builder.com' });
    expect(f).toEqual({
      name: 'Ann',
      company: '',
      email: 'ann@builder.com',
      communities: '',
      website: '',
    });
  });
});

describe('enquiryBody', () => {
  it('leads with the company and lists every field', () => {
    const body = enquiryBody(
      builderEnquirySchema.parse({
        name: 'Ann Lee',
        company: 'Lee Homes',
        email: 'ann@leehomes.com',
        communities: 'Waterside, Millcroft',
      }),
    );
    expect(body.split('\n')[0]).toBe('Builder enquiry from percho.co/builders: Lee Homes');
    expect(body).toContain('Communities: Waterside, Millcroft');
    expect(body).toContain('Email: ann@leehomes.com');
  });

  it('falls back to the name when no company is given', () => {
    const body = enquiryBody(builderEnquirySchema.parse({ name: 'Ann Lee', email: 'a@b.co' }));
    expect(body.split('\n')[0]).toBe('Builder enquiry from percho.co/builders: Ann Lee');
    expect(body).toContain('Company: —');
  });
});
