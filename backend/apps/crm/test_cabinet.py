from rest_framework.test import APITestCase

from apps.accounts.models import Account, Membership, Organization, Workspace
from apps.core.models import City
from apps.listings.models import Building, Complex, Layout, Listing, Property

from .models import Contact, Lead


class CabinetOverviewTests(APITestCase):
    def setUp(self):
        self.user = Account.objects.create(phone="+996500123901", name="Тест")
        self.client.force_authenticate(self.user)

    def workspace(self, organization_type, member_role="OWNER"):
        organization = Organization.objects.create(name=organization_type, type=organization_type)
        Membership.objects.create(account=self.user, organization=organization, org_role=member_role)
        return Workspace.objects.create(kind="ORGANIZATION", organization=organization)

    def test_agency_owner_sees_team_and_agency_leads(self):
        agency = self.workspace("AGENCY")
        contact = Contact.objects.create(workspace=agency, name="Клиент", phone="+996500123902")
        Lead.objects.create(workspace=agency, contact=contact, source="MANUAL")
        response = self.client.get("/api/v1/analytics/portfolio/", HTTP_X_WORKSPACE_ID=str(agency.id))

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["workspace"]["org_type"], "AGENCY")
        self.assertEqual(response.data["overview"]["team_count"], 1)
        self.assertEqual(response.data["overview"]["stages"], {"NEW": 1})

    def test_company_shows_portfolio_and_completed_deals(self):
        company = self.workspace("COMPANY")
        prop = Property.objects.create(workspace=company, created_by=self.user)
        Listing.objects.create(property=prop, author=self.user, status="PUBLISHED")
        contact = Contact.objects.create(workspace=company, name="Клиент", phone="+996500123903")
        Lead.objects.create(workspace=company, contact=contact, stage="WON", source="MANUAL")
        response = self.client.get("/api/v1/analytics/portfolio/", HTTP_X_WORKSPACE_ID=str(company.id))

        self.assertEqual(response.data["overview"]["published"], 1)
        self.assertEqual(response.data["overview"]["stages"], {"WON": 1})

    def test_projects_include_only_the_selected_developer(self):
        own = self.workspace("DEVELOPER")
        foreign = Organization.objects.create(name="Другая компания", type="DEVELOPER")
        city = City.objects.create(name_ru="Бишкек", slug="bishkek")
        project = Complex.objects.create(organization=own.organization, city=city, name="Наш ЖК")
        Complex.objects.create(organization=foreign, city=city, name="Чужой ЖК")
        Building.objects.create(complex=project, name="Первый корпус")
        Layout.objects.create(complex=project, area_total=60, units_free=3)

        url = "/api/v1/crm/development-projects/"
        response = self.client.get(url, HTTP_X_WORKSPACE_ID=str(own.id))
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([entry["name"] for entry in response.data["results"]], ["Наш ЖК"])
        self.assertEqual(response.data["results"][0]["buildings"], 1)

        portfolio = self.client.get("/api/v1/analytics/portfolio/", HTTP_X_WORKSPACE_ID=str(own.id))
        self.assertEqual(portfolio.data["overview"]["units_free"], 3)

        company = self.workspace("COMPANY")
        self.assertEqual(self.client.get(url, HTTP_X_WORKSPACE_ID=str(company.id)).status_code, 403)
