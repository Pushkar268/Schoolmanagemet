-- Runs once when the local Postgres container is first created.
-- Creates the restricted login the API uses (see apps/api/.env.example).
CREATE ROLE school_app LOGIN PASSWORD 'school_app' NOSUPERUSER NOBYPASSRLS;
CREATE DATABASE school_test;
