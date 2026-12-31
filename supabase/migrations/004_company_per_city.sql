-- The same firm can matter in two cities. A run for Regensburg must not take a row away from the Nuremberg list.
alter table companies drop constraint companies_domain_key;
alter table companies add constraint companies_domain_city_key unique (domain, city);
