-- Rename platform operator institution (run once on production DB)
UPDATE institutions
SET institution_name = 'THE IMIS ENTERPRISE LIMITED'
WHERE institution_code IN ('0001', '254001')
   OR institution_name LIKE '%MWENDEGU%'
   OR institution_name LIKE '%Mwendegu%';
