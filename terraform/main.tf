terraform {
  required_version = ">= 1.5"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.0"
    }
  }
}

variable "project_id" {
  type        = string
  description = "Globally unique project ID for this disposable experiment."
}

variable "org_id" {
  type        = string
  default     = null
  description = "Optional Google Cloud organization ID."
}

resource "google_project" "prototype" {
  name            = "Eidetic Drive Prototype"
  project_id      = var.project_id
  org_id          = var.org_id
  deletion_policy = "PREVENT"
}

resource "google_project_service" "drive" {
  project            = google_project.prototype.project_id
  service            = "drive.googleapis.com"
  disable_on_destroy = false
}
