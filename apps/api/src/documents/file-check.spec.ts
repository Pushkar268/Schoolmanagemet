import {
  attachmentHeader,
  cleanFileName,
  detectContentType,
} from './file-check.js';

describe('detectContentType', () => {
  it('recognises PDF, JPEG and PNG by their first bytes', () => {
    expect(detectContentType(Buffer.from('%PDF-1.7\n'))).toBe(
      'application/pdf',
    );
    expect(detectContentType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      'image/jpeg',
    );
    expect(
      detectContentType(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]),
      ),
    ).toBe('image/png');
  });

  it('refuses anything else, whatever it is called', () => {
    expect(detectContentType(Buffer.from('<html><script>'))).toBeNull();
    expect(detectContentType(Buffer.from('MZ'))).toBeNull();
    expect(detectContentType(Buffer.alloc(0))).toBeNull();
  });
});

describe('file names', () => {
  it('drops folders and control characters', () => {
    expect(cleanFileName('../../etc/pass"wd\n.pdf')).toBe('passwd.pdf');
    expect(cleanFileName('C:\\Users\\a\\tc.pdf')).toBe('tc.pdf');
    expect(cleanFileName('')).toBe('document');
  });

  it('keeps non-English names in the download header', () => {
    expect(attachmentHeader('जन्म प्रमाण.pdf')).toContain(
      "filename*=UTF-8''%E0%A4%9C",
    );
    expect(attachmentHeader('a;b.pdf')).toContain('filename="a_b.pdf"');
  });
});
