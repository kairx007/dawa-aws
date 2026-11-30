# Test prescriptions

Ground truth for extraction accuracy testing. Images are `rx01.jpg … rx15.jpg`;
expected medicines per image go in `expected.json`:

```json
{ "rx01.jpg": [{ "brand": "Glycomet SR 500", "saltKey": "metformin:500#tab#mr", "dosesPerDay": 2 }] }
```

## Before committing an image
- [ ] Collected with the patient's consent
- [ ] Patient name, phone number, address and doctor registration number blurred or cropped
- [ ] A second team member checked the image for leftover personal data
- [ ] `saltKey` follows `docs/DATA_MODEL.md`
