-- 5 Dec 2026 (APPLIED as migration diesel_rates_and_nss_card)
-- Diesel rates per month (from 1 Dec 2026: 0.444 OMR/L standard, 0.258 OMR/L with National Diesel Subsidy Card)
-- and the NSS card status on each vehicle (Units use diesel; default 'Not checked yet').
create table if not exists public.fuel_rates (
  month date primary key,
  diesel_std numeric(6,3) not null,
  diesel_nss numeric(6,3) not null,
  updated_by text,
  updated_at timestamptz default now()
);
alter table public.fuel_rates enable row level security;
create policy "read fuel rates" on public.fuel_rates for select to authenticated using (can_read() or app_role() = 'driver');
create policy "admin writes fuel rates" on public.fuel_rates for all to authenticated using (is_admin()) with check (is_admin());
insert into public.fuel_rates (month, diesel_std, diesel_nss, updated_by) values ('2026-12-01', 0.444, 0.258, 'System') on conflict (month) do nothing;

alter table public.transport_vehicles add column if not exists nss_card text default 'Not checked yet';
alter table public.transport_vehicles add column if not exists nss_card_no text;
alter table public.transport_vehicles add constraint transport_vehicles_nss_card_chk check (nss_card in ('Yes','No','Not checked yet'));

-- 5 Dec 2026 later (Owner): the rate is chosen on each BILL instead (Bills: Fuel -> Rate NSS 0.258 / Normal 0.444,
-- Petrol M91 0.229 / M95 0.239, lib/fuelRates.js, kept in company_docs.scan.rate). Bills before 1 Dec 2026 untouched.
-- The Vehicles page no longer shows fuel_rates or nss_card (columns kept, unused).
-- APPLIED migration company_cars_part: transport_vehicles.part may be 'Car' (company cars: 4WD and sedans).
alter table public.transport_vehicles drop constraint if exists transport_vehicles_part_check;
alter table public.transport_vehicles add constraint transport_vehicles_part_check check (part in ('Unit','Trailer','Car'));
-- Demo data added by SQL: cars AN 2201 Land Cruiser, AN 2202 Camry, AN 2203 Kia Cerato, AN 2204 Nissan Sunny;
-- Al Noor fuel bills PR-AN-0015 to 0026 (1 to 5 Dec 2026), diesel NSS and Normal, petrol M91 and M95.
